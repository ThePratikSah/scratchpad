use crate::languages::{effective_run_args, ExecutionPlan, ResolvedLanguage};
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::ipc::Channel;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::process::Command;
use tokio::sync::Mutex;

const MAX_OUTPUT_BYTES: usize = 1024 * 1024; // 1 MB cap per run to keep WebView responsive

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type")]
pub enum RunEvent {
    #[serde(rename = "started")]
    Started {
        #[serde(rename = "runId")]
        run_id: u64,
        tool: String,
    },
    #[serde(rename = "phase")]
    Phase {
        #[serde(rename = "runId")]
        run_id: u64,
        phase: String,
    },
    #[serde(rename = "stdout")]
    Stdout {
        #[serde(rename = "runId")]
        run_id: u64,
        text: String,
    },
    #[serde(rename = "stderr")]
    Stderr {
        #[serde(rename = "runId")]
        run_id: u64,
        text: String,
    },
    #[serde(rename = "finished")]
    Finished {
        #[serde(rename = "runId")]
        run_id: u64,
        #[serde(rename = "exitCode")]
        exit_code: Option<i32>,
        #[serde(rename = "compileMs")]
        compile_ms: Option<u64>,
        #[serde(rename = "runMs")]
        run_ms: u64,
        cancelled: bool,
    },
    #[serde(rename = "error")]
    Error {
        #[serde(rename = "runId")]
        run_id: u64,
        message: String,
    },
}

#[derive(Clone)]
struct ActiveRun {
    run_id: u64,
    pgid: Arc<AtomicI32>,
    cancelled: Arc<AtomicBool>,
}

pub struct RunState {
    next_id: AtomicU64,
    active: Mutex<Option<ActiveRun>>,
}

impl Default for RunState {
    fn default() -> Self {
        Self {
            next_id: AtomicU64::new(1),
            active: Mutex::new(None),
        }
    }
}

impl RunState {
    pub fn alloc_run_id(&self) -> u64 {
        self.next_id.fetch_add(1, Ordering::Relaxed)
    }

    pub async fn register_active(&self, run_id: u64) -> (Arc<AtomicI32>, Arc<AtomicBool>) {
        self.cancel_active().await;

        let pgid = Arc::new(AtomicI32::new(0));
        let cancelled = Arc::new(AtomicBool::new(false));
        let mut guard = self.active.lock().await;
        *guard = Some(ActiveRun {
            run_id,
            pgid: pgid.clone(),
            cancelled: cancelled.clone(),
        });
        (pgid, cancelled)
    }

    pub async fn clear_if_matches(&self, run_id: u64) {
        let mut guard = self.active.lock().await;
        if let Some(active) = guard.as_ref() {
            if active.run_id == run_id {
                *guard = None;
            }
        }
    }

    pub async fn cancel_active(&self) -> bool {
        let active = {
            let mut guard = self.active.lock().await;
            guard.take()
        };

        let Some(active) = active else {
            return false;
        };

        active.cancelled.store(true, Ordering::SeqCst);
        let pgid = active.pgid.load(Ordering::SeqCst);
        if pgid > 0 {
            kill_process_group(pgid).await;
        }
        true
    }
}

async fn kill_process_group(pgid: i32) {
    unsafe {
        libc::killpg(pgid, libc::SIGTERM);
    }
    tokio::time::sleep(Duration::from_millis(180)).await;
    // Escalate to SIGKILL in case the process ignored SIGTERM.
    let still_alive = unsafe { libc::killpg(pgid, 0) == 0 };
    if still_alive {
        unsafe {
            libc::killpg(pgid, libc::SIGKILL);
        }
    }
}

static NEXT_TEMP_SEQ: AtomicU64 = AtomicU64::new(1);

struct TempRunDir {
    path: PathBuf,
}

impl TempRunDir {
    fn create(run_id: u64) -> std::io::Result<Self> {
        let pid = std::process::id();
        let seq = NEXT_TEMP_SEQ.fetch_add(1, Ordering::Relaxed);
        let path = std::env::temp_dir()
            .join("scratchpad-runs")
            .join(format!("run-{pid}-{run_id}-{seq}"));
        std::fs::create_dir_all(&path)?;
        Ok(Self { path })
    }
}

impl Drop for TempRunDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.path);
    }
}

async fn stream_pipe<R: AsyncRead + Unpin>(
    mut reader: R,
    run_id: u64,
    is_stderr: bool,
    total_bytes: Arc<AtomicU64>,
    truncated: Arc<AtomicBool>,
    on_event: Channel<RunEvent>,
) {
    let mut buf = [0u8; 4096];
    let mut pending = Vec::<u8>::new();

    loop {
        match reader.read(&mut buf).await {
            Ok(0) => break,
            Ok(n) => {
                let prev = total_bytes.fetch_add(n as u64, Ordering::Relaxed);
                if prev as usize >= MAX_OUTPUT_BYTES {
                    if !truncated.swap(true, Ordering::SeqCst) {
                        let _ = on_event.send(RunEvent::Stderr {
                            run_id,
                            text: "\n[output truncated at 1 MB]\n".to_string(),
                        });
                    }
                    continue;
                }

                let allowed = (MAX_OUTPUT_BYTES - prev as usize).min(n);
                pending.extend_from_slice(&buf[..allowed]);

                // Emit valid UTF-8 prefix, keeping incomplete multi-byte trailing sequence for next read.
                let emit_len = match std::str::from_utf8(&pending) {
                    Ok(_) => pending.len(),
                    Err(err) => {
                        if err.error_len().is_none() {
                            err.valid_up_to()
                        } else {
                            pending.len()
                        }
                    }
                };

                if emit_len > 0 {
                    let chunk = String::from_utf8_lossy(&pending[..emit_len]).into_owned();
                    pending.drain(..emit_len);
                    let event = if is_stderr {
                        RunEvent::Stderr { run_id, text: chunk }
                    } else {
                        RunEvent::Stdout { run_id, text: chunk }
                    };
                    let _ = on_event.send(event);
                }
            }
            Err(_) => break,
        }
    }

    if !pending.is_empty() {
        let chunk = String::from_utf8_lossy(&pending).into_owned();
        let event = if is_stderr {
            RunEvent::Stderr { run_id, text: chunk }
        } else {
            RunEvent::Stdout { run_id, text: chunk }
        };
        let _ = on_event.send(event);
    }
}

async fn spawn_and_stream(
    bin: &Path,
    args: &[String],
    cwd: &Path,
    stdin_text: Option<&str>,
    run_id: u64,
    pgid_slot: &Arc<AtomicI32>,
    cancelled: &Arc<AtomicBool>,
    on_event: &Channel<RunEvent>,
) -> Result<Option<i32>, String> {
    let mut cmd = Command::new(bin);
    cmd.args(args)
        .current_dir(cwd)
        .stdin(if stdin_text.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .process_group(0);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to launch {}: {e}", bin.display()))?;

    if let Some(pid) = child.id() {
        pgid_slot.store(pid as i32, Ordering::SeqCst);
        if cancelled.load(Ordering::SeqCst) {
            kill_process_group(pid as i32).await;
        }
    }

    if let Some(input) = stdin_text {
        if let Some(mut child_stdin) = child.stdin.take() {
            if !input.is_empty() {
                let _ = child_stdin.write_all(input.as_bytes()).await;
            }
            let _ = child_stdin.shutdown().await;
        }
    }

    let total_bytes = Arc::new(AtomicU64::new(0));
    let truncated = Arc::new(AtomicBool::new(false));

    let stdout_task = child.stdout.take().map(|stdout| {
        tokio::spawn(stream_pipe(
            stdout,
            run_id,
            false,
            total_bytes.clone(),
            truncated.clone(),
            on_event.clone(),
        ))
    });
    let stderr_task = child.stderr.take().map(|stderr| {
        tokio::spawn(stream_pipe(
            stderr,
            run_id,
            true,
            total_bytes,
            truncated,
            on_event.clone(),
        ))
    });

    let status = child
        .wait()
        .await
        .map_err(|e| format!("Process wait failed: {e}"))?;

    pgid_slot.store(0, Ordering::SeqCst);

    if let Some(task) = stdout_task {
        let _ = task.await;
    }
    if let Some(task) = stderr_task {
        let _ = task.await;
    }

    Ok(status.code())
}

pub async fn execute_code(
    run_state: &RunState,
    languages: &HashMap<String, ResolvedLanguage>,
    language_id: &str,
    code: &str,
    stdin_text: &str,
    on_event: Channel<RunEvent>,
) -> Result<(), String> {
    let resolved = languages
        .get(language_id)
        .ok_or_else(|| format!("Unknown language: {language_id}"))?;

    let primary_bin = resolved.primary_bin.clone().ok_or_else(|| {
        format!(
            "{} toolchain not found on PATH. {}",
            resolved.spec.name, resolved.spec.install_hint
        )
    })?;
    let primary_name = resolved
        .primary_name
        .clone()
        .unwrap_or_else(|| resolved.spec.name.to_string());

    let run_id = run_state.alloc_run_id();
    let (pgid_slot, cancelled) = run_state.register_active(run_id).await;

    let _ = on_event.send(RunEvent::Started {
        run_id,
        tool: primary_name.clone(),
    });

    let result = execute_inner(
        run_id,
        resolved,
        &primary_bin,
        &primary_name,
        code,
        stdin_text,
        &pgid_slot,
        &cancelled,
        &on_event,
    )
    .await;

    run_state.clear_if_matches(run_id).await;

    if let Err(err) = result {
        let _ = on_event.send(RunEvent::Error {
            run_id,
            message: err.clone(),
        });
        return Err(err);
    }

    Ok(())
}

/// Extract the entry-point Java class name (`public class Foo` or fallback `class Foo`).
fn detect_java_main_class(code: &str) -> String {
    let bytes = code.as_bytes();
    let mut tokens: Vec<String> = Vec::new();
    let mut i = 0;

    while i < bytes.len() {
        let b = bytes[i];
        // Line comment
        if b == b'/' && i + 1 < bytes.len() && bytes[i + 1] == b'/' {
            i += 2;
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        // Block comment
        if b == b'/' && i + 1 < bytes.len() && bytes[i + 1] == b'*' {
            i += 2;
            while i + 1 < bytes.len() && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
                i += 1;
            }
            i = (i + 2).min(bytes.len());
            continue;
        }
        // String or char literal
        if b == b'"' || b == b'\'' {
            let quote = b;
            i += 1;
            while i < bytes.len() {
                if bytes[i] == b'\\' {
                    i += 2;
                    continue;
                }
                if bytes[i] == quote {
                    i += 1;
                    break;
                }
                i += 1;
            }
            continue;
        }
        // Identifier / keyword token
        if b.is_ascii_alphabetic() || b == b'_' || b == b'$' {
            let start = i;
            i += 1;
            while i < bytes.len()
                && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_' || bytes[i] == b'$')
            {
                i += 1;
            }
            tokens.push(code[start..i].to_string());
            continue;
        }
        i += 1;
    }

    for win in tokens.windows(3) {
        if win[0] == "public" && win[1] == "class" {
            return win[2].clone();
        }
    }
    for win in tokens.windows(2) {
        if win[0] == "class" {
            return win[1].clone();
        }
    }
    "Main".to_string()
}

#[allow(clippy::too_many_arguments)]
async fn execute_inner(
    run_id: u64,
    resolved: &ResolvedLanguage,
    primary_bin: &Path,
    primary_name: &str,
    code: &str,
    stdin_text: &str,
    pgid_slot: &Arc<AtomicI32>,
    cancelled: &Arc<AtomicBool>,
    on_event: &Channel<RunEvent>,
) -> Result<(), String> {
    let temp_dir = TempRunDir::create(run_id)
        .map_err(|e| format!("Failed to create temporary run directory: {e}"))?;

    let java_class = if resolved.spec.id == "java" {
        detect_java_main_class(code)
    } else {
        "Main".to_string()
    };
    let source_filename = if resolved.spec.id == "java" {
        format!("{java_class}.java")
    } else {
        resolved.spec.source_filename.to_string()
    };

    let src_path = temp_dir.path.join(&source_filename);
    std::fs::write(&src_path, code)
        .map_err(|e| format!("Failed to write temporary source file: {e}"))?;

    let src_str = src_path.to_string_lossy().into_owned();
    let dir_str = temp_dir.path.to_string_lossy().into_owned();
    let bin_path = temp_dir.path.join("scratch_bin");
    let bin_str = bin_path.to_string_lossy().into_owned();

    match resolved.spec.plan {
        ExecutionPlan::Compiled { compile_args } => {
            let _ = on_event.send(RunEvent::Phase {
                run_id,
                phase: "compiling".to_string(),
            });

            let args: Vec<String> = compile_args
                .iter()
                .map(|a| a.replace("{src}", &src_str).replace("{bin}", &bin_str))
                .collect();

            let compile_start = Instant::now();
            let compile_code = spawn_and_stream(
                primary_bin,
                &args,
                &temp_dir.path,
                None,
                run_id,
                pgid_slot,
                cancelled,
                on_event,
            )
            .await?;
            let compile_ms = compile_start.elapsed().as_millis() as u64;

            if cancelled.load(Ordering::SeqCst) || compile_code != Some(0) {
                let _ = on_event.send(RunEvent::Finished {
                    run_id,
                    exit_code: compile_code,
                    compile_ms: Some(compile_ms),
                    run_ms: 0,
                    cancelled: cancelled.load(Ordering::SeqCst),
                });
                return Ok(());
            }

            let _ = on_event.send(RunEvent::Phase {
                run_id,
                phase: "running".to_string(),
            });

            let run_start = Instant::now();
            let exit_code = spawn_and_stream(
                &bin_path,
                &[],
                &temp_dir.path,
                Some(stdin_text),
                run_id,
                pgid_slot,
                cancelled,
                on_event,
            )
            .await?;
            let run_ms = run_start.elapsed().as_millis() as u64;

            let _ = on_event.send(RunEvent::Finished {
                run_id,
                exit_code,
                compile_ms: Some(compile_ms),
                run_ms,
                cancelled: cancelled.load(Ordering::SeqCst),
            });
        }
        ExecutionPlan::CompileAndRunWith {
            compile_args,
            run_args,
            ..
        } => {
            let runner_bin = resolved
                .secondary_bin
                .as_ref()
                .ok_or_else(|| "Runtime binary missing".to_string())?;

            let _ = on_event.send(RunEvent::Phase {
                run_id,
                phase: "compiling".to_string(),
            });

            let c_args: Vec<String> = compile_args
                .iter()
                .map(|a| a.replace("{src}", &src_str).replace("{dir}", &dir_str))
                .collect();

            let compile_start = Instant::now();
            let compile_code = spawn_and_stream(
                primary_bin,
                &c_args,
                &temp_dir.path,
                None,
                run_id,
                pgid_slot,
                cancelled,
                on_event,
            )
            .await?;
            let compile_ms = compile_start.elapsed().as_millis() as u64;

            if cancelled.load(Ordering::SeqCst) || compile_code != Some(0) {
                let _ = on_event.send(RunEvent::Finished {
                    run_id,
                    exit_code: compile_code,
                    compile_ms: Some(compile_ms),
                    run_ms: 0,
                    cancelled: cancelled.load(Ordering::SeqCst),
                });
                return Ok(());
            }

            let _ = on_event.send(RunEvent::Phase {
                run_id,
                phase: "running".to_string(),
            });

            let r_args = effective_run_args(primary_name, run_args, &src_str, &dir_str, &java_class);
            let run_start = Instant::now();
            let exit_code = spawn_and_stream(
                runner_bin,
                &r_args,
                &temp_dir.path,
                Some(stdin_text),
                run_id,
                pgid_slot,
                cancelled,
                on_event,
            )
            .await?;
            let run_ms = run_start.elapsed().as_millis() as u64;

            let _ = on_event.send(RunEvent::Finished {
                run_id,
                exit_code,
                compile_ms: Some(compile_ms),
                run_ms,
                cancelled: cancelled.load(Ordering::SeqCst),
            });
        }
        ExecutionPlan::Interpreted { run_args } => {
            let _ = on_event.send(RunEvent::Phase {
                run_id,
                phase: "running".to_string(),
            });

            let args = effective_run_args(primary_name, run_args, &src_str, &dir_str, &java_class);
            let run_start = Instant::now();
            let exit_code = spawn_and_stream(
                primary_bin,
                &args,
                &temp_dir.path,
                Some(stdin_text),
                run_id,
                pgid_slot,
                cancelled,
                on_event,
            )
            .await?;
            let run_ms = run_start.elapsed().as_millis() as u64;

            let _ = on_event.send(RunEvent::Finished {
                run_id,
                exit_code,
                compile_ms: None,
                run_ms,
                cancelled: cancelled.load(Ordering::SeqCst),
            });
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::languages::detect_all;
    use tokio::sync::mpsc;

    async fn run_for_test(
        language_id: &str,
        code: &str,
        stdin_text: &str,
    ) -> (String, String, Option<i32>, bool) {
        let langs = detect_all();
        let resolved = langs.get(language_id).expect("unknown test language");
        let bin = resolved.primary_bin.as_ref().expect("toolchain missing");
        let name = resolved.primary_name.as_deref().unwrap_or(language_id);
        let state = RunState::default();
        let run_id = state.alloc_run_id();
        let (pgid_slot, cancelled) = state.register_active(run_id).await;

        let (tx, mut rx) = mpsc::unbounded_channel();
        let channel = Channel::new(move |body| {
            if let tauri::ipc::InvokeResponseBody::Json(json_str) = body {
                let _ = tx.send(json_str);
            }
            Ok(())
        });

        execute_inner(
            run_id,
            resolved,
            bin,
            name,
            code,
            stdin_text,
            &pgid_slot,
            &cancelled,
            &channel,
        )
        .await
        .expect("execute_inner failed");

        drop(channel);

        let mut stdout = String::new();
        let mut stderr = String::new();
        let mut exit_code = None;
        let mut was_cancelled = false;

        while let Some(raw) = rx.recv().await {
            let v: serde_json::Value = serde_json::from_str(&raw).unwrap();
            match v["type"].as_str().unwrap_or("") {
                "stdout" => stdout.push_str(v["text"].as_str().unwrap_or("")),
                "stderr" => stderr.push_str(v["text"].as_str().unwrap_or("")),
                "finished" => {
                    exit_code = v["exitCode"].as_i64().map(|x| x as i32);
                    was_cancelled = v["cancelled"].as_bool().unwrap_or(false);
                }
                _ => {}
            }
        }

        (stdout, stderr, exit_code, was_cancelled)
    }

    #[tokio::test]
    async fn executes_python_with_stdin_if_available() {
        let langs = detect_all();
        if langs.get("python").and_then(|l| l.primary_bin.as_ref()).is_none() {
            return;
        }
        let (out, err, code, cancelled) = run_for_test(
            "python",
            "name = input().strip()\nprint(f'hi {name}')\n",
            "scratchpad\n",
        )
        .await;
        assert_eq!(code, Some(0), "stderr: {err}");
        assert!(!cancelled);
        assert_eq!(out.trim(), "hi scratchpad");
    }

    #[tokio::test]
    async fn compiles_and_runs_c_and_reports_compile_error() {
        let langs = detect_all();
        if langs.get("c").and_then(|l| l.primary_bin.as_ref()).is_none() {
            return;
        }
        let (out, err, code, _) = run_for_test(
            "c",
            "#include <stdio.h>\nint main(void){ int x; scanf(\"%d\", &x); printf(\"%d\", x*2); return 0; }\n",
            "21\n",
        )
        .await;
        assert_eq!(code, Some(0), "stderr: {err}");
        assert_eq!(out.trim(), "42");

        let (_, bad_err, bad_code, _) =
            run_for_test("c", "int main(void) { broken_syntax }", "").await;
        assert_ne!(bad_code, Some(0));
        assert!(!bad_err.is_empty());
    }

    #[tokio::test]
    async fn compiles_and_runs_rust_if_available() {
        let langs = detect_all();
        if langs.get("rust").and_then(|l| l.primary_bin.as_ref()).is_none() {
            return;
        }
        let (out, err, code, _) =
            run_for_test("rust", "fn main() { println!(\"rust ok\"); }\n", "").await;
        assert_eq!(code, Some(0), "stderr: {err}");
        assert_eq!(out.trim(), "rust ok");
    }

    #[tokio::test]
    async fn cancels_infinite_loop_cleanly() {
        let langs = detect_all();
        if langs.get("python").and_then(|l| l.primary_bin.as_ref()).is_none() {
            return;
        }
        let resolved = langs.get("python").unwrap().clone();
        let bin = resolved.primary_bin.clone().unwrap();
        let name = resolved.primary_name.clone().unwrap();
        let state = Arc::new(RunState::default());
        let run_id = state.alloc_run_id();
        let (pgid_slot, cancelled) = state.register_active(run_id).await;

        let channel = Channel::new(|_| Ok(()));
        let state_for_cancel = state.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(120)).await;
            assert!(state_for_cancel.cancel_active().await);
        });

        execute_inner(
            run_id,
            &resolved,
            &bin,
            &name,
            "import time\nwhile True:\n    time.sleep(0.05)\n",
            "",
            &pgid_slot,
            &cancelled,
            &channel,
        )
        .await
        .expect("execute_inner failed");

        assert!(cancelled.load(Ordering::SeqCst));
    }

    #[test]
    fn detects_java_public_or_fallback_class_name() {
        assert_eq!(
            detect_java_main_class(
                "// public class Ignored\n/* class AlsoIgnored */\npublic class Solution { public static void main(String[] a) {} }"
            ),
            "Solution"
        );
        assert_eq!(
            detect_java_main_class("class Practice { public static void main(String[] a) {} }"),
            "Practice"
        );
        assert_eq!(detect_java_main_class("String s = \"public class Fake\";"), "Main");
    }
}
