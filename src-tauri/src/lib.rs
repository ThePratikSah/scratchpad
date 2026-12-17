mod languages;
mod runner;
mod storage;

use languages::{
    detect_all, find_language_by_id, language_id_from_extension, to_language_info_list,
    LanguageInfo, ResolvedLanguage,
};
use runner::{execute_code, RunEvent, RunState};
use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::RwLock;
use storage::{ScratchSheet, ScratchStore, WorkspaceData};
use tauri::ipc::Channel;
use tauri::{Manager, State};

struct LanguageCache(RwLock<HashMap<String, ResolvedLanguage>>);

#[tauri::command]
fn list_languages(cache: State<'_, LanguageCache>) -> Result<Vec<LanguageInfo>, String> {
    let guard = cache
        .0
        .read()
        .map_err(|_| "Language cache poisoned".to_string())?;
    Ok(to_language_info_list(&guard))
}

#[tauri::command]
fn refresh_languages(cache: State<'_, LanguageCache>) -> Result<Vec<LanguageInfo>, String> {
    let detected = detect_all();
    let list = to_language_info_list(&detected);
    let mut guard = cache
        .0
        .write()
        .map_err(|_| "Language cache poisoned".to_string())?;
    *guard = detected;
    Ok(list)
}

#[tauri::command]
async fn run_code(
    language_id: String,
    code: String,
    stdin_text: String,
    on_event: Channel<RunEvent>,
    run_state: State<'_, RunState>,
    cache: State<'_, LanguageCache>,
) -> Result<(), String> {
    let languages = {
        let guard = cache
            .0
            .read()
            .map_err(|_| "Language cache poisoned".to_string())?;
        guard.clone()
    };

    execute_code(
        &run_state,
        &languages,
        &language_id,
        &code,
        &stdin_text,
        on_event,
    )
    .await
}

#[tauri::command]
async fn stop_run(run_state: State<'_, RunState>) -> Result<bool, String> {
    Ok(run_state.cancel_active().await)
}

#[tauri::command]
fn load_workspace(store: State<'_, ScratchStore>) -> Result<WorkspaceData, String> {
    store.load_workspace()
}

#[tauri::command]
fn save_sheet(sheet: ScratchSheet, store: State<'_, ScratchStore>) -> Result<(), String> {
    store.save_sheet(&sheet)
}

#[tauri::command]
fn delete_sheet(id: String, store: State<'_, ScratchStore>) -> Result<(), String> {
    store.delete_sheet(&id)
}

#[tauri::command]
fn set_active_sheet(id: String, store: State<'_, ScratchStore>) -> Result<(), String> {
    store.set_active_sheet(&id)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenedFile {
    path: String,
    title: String,
    language_id: Option<String>,
    code: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SavedFileResult {
    path: String,
    title: String,
    language_id: Option<String>,
}

fn title_from_path(path: &std::path::Path) -> String {
    path.file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .or_else(|| path.file_name().and_then(|s| s.to_str()))
        .unwrap_or("Untitled")
        .to_string()
}

fn build_default_filename(default_title: &str, ext: Option<&str>) -> String {
    let cleaned: String = default_title
        .trim()
        .chars()
        .map(|c| if matches!(c, '/' | '\\' | ':') { '-' } else { c })
        .collect();
    let base = if cleaned.is_empty() {
        "Scratch".to_string()
    } else {
        cleaned
    };
    match ext {
        Some(ext) if !ext.is_empty() => {
            let suffix = format!(".{}", ext.to_ascii_lowercase());
            if base.to_ascii_lowercase().ends_with(&suffix) {
                base
            } else {
                format!("{base}{suffix}")
            }
        }
        _ => base,
    }
}

async fn run_osascript_path_dialog(
    app: &tauri::AppHandle,
    script: &str,
    args: &[&str],
) -> Result<Option<PathBuf>, String> {
    let mut cmd = tokio::process::Command::new("/usr/bin/osascript");
    cmd.arg("-e").arg(script);
    if !args.is_empty() {
        cmd.arg("--").args(args);
    }

    let output = cmd
        .output()
        .await
        .map_err(|e| format!("Failed to launch macOS file dialog: {e}"))?;

    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_focus();
    }

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "File dialog failed".to_string()
        } else {
            stderr
        });
    }

    let chosen = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if chosen.is_empty() {
        Ok(None)
    } else {
        Ok(Some(PathBuf::from(chosen)))
    }
}

#[tauri::command]
async fn open_source_file(app: tauri::AppHandle) -> Result<Option<OpenedFile>, String> {
    let script = r#"
activate
try
    set chosenFile to choose file with prompt "Open File"
    return POSIX path of chosenFile
on error number -128
    return ""
end try
"#;

    let Some(path) = run_osascript_path_dialog(&app, script, &[]).await? else {
        return Ok(None);
    };

    let code = std::fs::read_to_string(&path)
        .map_err(|e| format!("Could not read {}: {e}", path.display()))?;
    let title = title_from_path(&path);
    let language_id = path
        .extension()
        .and_then(|e| e.to_str())
        .and_then(language_id_from_extension)
        .map(str::to_string);

    Ok(Some(OpenedFile {
        path: path.to_string_lossy().into_owned(),
        title,
        language_id,
        code,
    }))
}

#[tauri::command]
async fn save_source_file(
    app: tauri::AppHandle,
    code: String,
    language_id: String,
    default_title: String,
    existing_path: Option<String>,
    force_dialog: bool,
) -> Result<Option<SavedFileResult>, String> {
    let existing = existing_path.filter(|p| !p.trim().is_empty());
    let spec = find_language_by_id(&language_id);

    let mut target_path = if !force_dialog {
        match existing {
            Some(path) => PathBuf::from(path),
            None => return Ok(None),
        }
    } else {
        let (default_name, default_dir) = if let Some(ref existing_str) = existing {
            let existing_buf = PathBuf::from(existing_str);
            let name = existing_buf
                .file_name()
                .and_then(|s| s.to_str())
                .map(str::to_string)
                .unwrap_or_else(|| {
                    build_default_filename(&default_title, spec.map(|s| s.extension))
                });
            let dir = existing_buf
                .parent()
                .filter(|p| p.exists())
                .map(|p| p.to_string_lossy().into_owned())
                .unwrap_or_default();
            (name, dir)
        } else {
            (
                build_default_filename(&default_title, spec.map(|s| s.extension)),
                String::new(),
            )
        };

        let script = r#"
on run argv
    set defaultName to item 1 of argv
    set defaultDir to item 2 of argv
    activate
    try
        if defaultDir is not "" then
            set chosenFile to choose file name with prompt "Save File" default name defaultName default location (POSIX file defaultDir)
        else
            set chosenFile to choose file name with prompt "Save File" default name defaultName
        end if
        return POSIX path of chosenFile
    on error number -128
        return ""
    end try
end run
"#;

        let Some(chosen) =
            run_osascript_path_dialog(&app, script, &[&default_name, &default_dir]).await?
        else {
            return Ok(None);
        };
        chosen
    };

    if force_dialog && target_path.extension().is_none() {
        if let Some(spec) = spec {
            target_path.set_extension(spec.extension);
        }
    }

    std::fs::write(&target_path, code.as_bytes())
        .map_err(|e| format!("Failed to save {}: {e}", target_path.display()))?;

    let title = title_from_path(&target_path);
    let detected_lang = target_path
        .extension()
        .and_then(|e| e.to_str())
        .and_then(language_id_from_extension)
        .map(str::to_string);

    Ok(Some(SavedFileResult {
        path: target_path.to_string_lossy().into_owned(),
        title,
        language_id: detected_lang,
    }))
}

#[tauri::command]
fn open_saved_location(
    sheet_id: Option<String>,
    store: State<'_, ScratchStore>,
) -> Result<(), String> {
    let (target, reveal_file) = store.resolve_reveal_target(sheet_id.as_deref())?;
    let mut cmd = std::process::Command::new("open");
    if reveal_file {
        cmd.arg("-R");
    }
    cmd.arg(&target)
        .spawn()
        .map_err(|e| format!("Failed to open Finder at {}: {e}", target.display()))?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "macos")]
    {
        if let Err(err) = fix_path_env::fix() {
            eprintln!("Warning: could not inherit login shell PATH: {err}");
        }
    }

    let initial_languages = detect_all();

    tauri::Builder::default()
        .manage(RunState::default())
        .manage(LanguageCache(RwLock::new(initial_languages)))
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            let store = ScratchStore::new(app_data_dir)?;
            app.manage(store);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_languages,
            refresh_languages,
            run_code,
            stop_run,
            load_workspace,
            save_sheet,
            delete_sheet,
            set_active_sheet,
            open_source_file,
            save_source_file,
            open_saved_location,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Scratchpad");
}
