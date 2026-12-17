use serde::Serialize;
use std::collections::HashMap;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub enum ExecutionPlan {
    /// Compile source file to binary, then execute binary.
    Compiled {
        compile_args: &'static [&'static str],
    },
    /// Execute a separate compile command (e.g. javac), then a separate runtime command (e.g. java).
    CompileAndRunWith {
        compile_args: &'static [&'static str],
        runner_candidates: &'static [&'static str],
        run_args: &'static [&'static str],
    },
    /// Execute source file directly via an interpreter / script runner.
    Interpreted { run_args: &'static [&'static str] },
}

#[derive(Debug, Clone)]
pub struct LanguageSpec {
    pub id: &'static str,
    pub name: &'static str,
    pub extension: &'static str,
    pub source_filename: &'static str,
    pub candidates: &'static [&'static str],
    pub install_hint: &'static str,
    pub starter_code: &'static str,
    pub plan: ExecutionPlan,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LanguageInfo {
    pub id: String,
    pub name: String,
    pub extension: String,
    pub available: bool,
    pub resolved_tool: Option<String>,
    pub install_hint: String,
    pub starter_code: String,
}

#[derive(Debug, Clone)]
pub struct ResolvedLanguage {
    pub spec: &'static LanguageSpec,
    pub primary_bin: Option<PathBuf>,
    pub primary_name: Option<String>,
    pub secondary_bin: Option<PathBuf>,
}

pub const LANGUAGES: &[LanguageSpec] = &[
    LanguageSpec {
        id: "cpp",
        name: "C++",
        extension: "cpp",
        source_filename: "main.cpp",
        candidates: &["clang++", "g++"],
        install_hint: "Install Xcode Command Line Tools (`xcode-select --install`) or GCC via Homebrew.",
        starter_code: "#include <iostream>\n\nint main() {\n    std::cout << \"Hello from C++!\\n\";\n    return 0;\n}\n",
        plan: ExecutionPlan::Compiled {
            compile_args: &["-std=c++20", "-O2", "{src}", "-o", "{bin}"],
        },
    },
    LanguageSpec {
        id: "c",
        name: "C",
        extension: "c",
        source_filename: "main.c",
        candidates: &["clang", "gcc"],
        install_hint: "Install Xcode Command Line Tools (`xcode-select --install`) or GCC via Homebrew.",
        starter_code: "#include <stdio.h>\n\nint main(void) {\n    printf(\"Hello from C!\\n\");\n    return 0;\n}\n",
        plan: ExecutionPlan::Compiled {
            compile_args: &["-std=c17", "-O2", "{src}", "-o", "{bin}"],
        },
    },
    LanguageSpec {
        id: "rust",
        name: "Rust",
        extension: "rs",
        source_filename: "main.rs",
        candidates: &["rustc"],
        install_hint: "Install Rust via `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`.",
        starter_code: "fn main() {\n    println!(\"Hello from Rust!\");\n}\n",
        plan: ExecutionPlan::Compiled {
            compile_args: &["-O", "{src}", "-o", "{bin}"],
        },
    },
    LanguageSpec {
        id: "go",
        name: "Go",
        extension: "go",
        source_filename: "main.go",
        candidates: &["go"],
        install_hint: "Install Go via `brew install go` or from https://go.dev/dl/.",
        starter_code: "package main\n\nimport \"fmt\"\n\nfunc main() {\n\tfmt.Println(\"Hello from Go!\")\n}\n",
        plan: ExecutionPlan::Compiled {
            compile_args: &["build", "-o", "{bin}", "{src}"],
        },
    },
    LanguageSpec {
        id: "python",
        name: "Python",
        extension: "py",
        source_filename: "main.py",
        candidates: &["python3", "python"],
        install_hint: "Install Python 3 via `brew install python` or Xcode Command Line Tools.",
        starter_code: "def main():\n    print(\"Hello from Python!\")\n\n\nif __name__ == \"__main__\":\n    main()\n",
        plan: ExecutionPlan::Interpreted {
            run_args: &["-u", "{src}"],
        },
    },
    LanguageSpec {
        id: "javascript",
        name: "JavaScript",
        extension: "js",
        source_filename: "main.js",
        candidates: &["node", "bun", "deno"],
        install_hint: "Install Node.js (`brew install node`) or Bun (`brew install oven-sh/bun/bun`).",
        starter_code: "console.log(\"Hello from JavaScript!\");\n",
        plan: ExecutionPlan::Interpreted {
            run_args: &["{src}"],
        },
    },
    LanguageSpec {
        id: "typescript",
        name: "TypeScript",
        extension: "ts",
        source_filename: "main.ts",
        candidates: &["bun", "tsx", "deno", "node"],
        install_hint: "Install Bun, tsx, Deno, or Node 22.6+.",
        starter_code: "const greet = (name: string): string => `Hello from ${name}!`;\nconsole.log(greet(\"TypeScript\"));\n",
        plan: ExecutionPlan::Interpreted {
            run_args: &["{src}"],
        },
    },
    LanguageSpec {
        id: "php",
        name: "PHP",
        extension: "php",
        source_filename: "main.php",
        candidates: &["php"],
        install_hint: "Install PHP via `brew install php`.",
        starter_code: "<?php\n\necho \"Hello from PHP!\\n\";\n",
        plan: ExecutionPlan::Interpreted {
            run_args: &["{src}"],
        },
    },
    LanguageSpec {
        id: "swift",
        name: "Swift",
        extension: "swift",
        source_filename: "main.swift",
        candidates: &["swift"],
        install_hint: "Install Xcode or Xcode Command Line Tools (`xcode-select --install`).",
        starter_code: "print(\"Hello from Swift!\")\n",
        plan: ExecutionPlan::Interpreted {
            run_args: &["{src}"],
        },
    },
    LanguageSpec {
        id: "java",
        name: "Java",
        extension: "java",
        source_filename: "Main.java",
        candidates: &["javac"],
        install_hint: "Install a JDK via `brew install openjdk`.",
        starter_code: "public class Main {\n    public static void main(String[] args) {\n        System.out.println(\"Hello from Java!\");\n    }\n}\n",
        plan: ExecutionPlan::CompileAndRunWith {
            compile_args: &["{src}"],
            runner_candidates: &["java"],
            run_args: &["-cp", "{dir}", "{class}"],
        },
    },
    LanguageSpec {
        id: "kotlin",
        name: "Kotlin",
        extension: "kt",
        source_filename: "main.kt",
        candidates: &["kotlinc"],
        install_hint: "Install Kotlin via `brew install kotlin`.",
        starter_code: "fun main() {\n    println(\"Hello from Kotlin!\")\n}\n",
        plan: ExecutionPlan::CompileAndRunWith {
            compile_args: &["{src}", "-include-runtime", "-d", "{dir}/main.jar"],
            runner_candidates: &["java"],
            run_args: &["-jar", "{dir}/main.jar"],
        },
    },
    LanguageSpec {
        id: "ruby",
        name: "Ruby",
        extension: "rb",
        source_filename: "main.rb",
        candidates: &["ruby"],
        install_hint: "Install Ruby via `brew install ruby`.",
        starter_code: "puts \"Hello from Ruby!\"\n",
        plan: ExecutionPlan::Interpreted {
            run_args: &["{src}"],
        },
    },
    LanguageSpec {
        id: "shell",
        name: "Shell",
        extension: "sh",
        source_filename: "main.sh",
        candidates: &["zsh", "bash"],
        install_hint: "zsh or bash should be available in `/bin`.",
        starter_code: "echo \"Hello from Shell!\"\n",
        plan: ExecutionPlan::Interpreted {
            run_args: &["{src}"],
        },
    },
];

fn is_executable_file(path: &Path) -> bool {
    let Ok(meta) = std::fs::metadata(path) else {
        return false;
    };
    if !meta.is_file() {
        return false;
    }
    meta.permissions().mode() & 0o111 != 0
}

/// Find the first executable matching `name` in the current `PATH`.
pub fn find_executable(name: &str) -> Option<PathBuf> {
    let path_var = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path_var) {
        let candidate = dir.join(name);
        if is_executable_file(&candidate) {
            return Some(candidate);
        }
    }
    None
}

pub fn detect_all() -> HashMap<String, ResolvedLanguage> {
    let mut map = HashMap::with_capacity(LANGUAGES.len());

    for spec in LANGUAGES {
        let mut primary_bin = None;
        let mut primary_name = None;

        for &candidate in spec.candidates {
            if let Some(path) = find_executable(candidate) {
                primary_bin = Some(path);
                primary_name = Some(candidate.to_string());
                break;
            }
        }

        let secondary_bin = match spec.plan {
            ExecutionPlan::CompileAndRunWith {
                runner_candidates, ..
            } => {
                let mut found = None;
                for &runner in runner_candidates {
                    if let Some(path) = find_executable(runner) {
                        found = Some(path);
                        break;
                    }
                }
                if found.is_none() {
                    primary_bin = None;
                    primary_name = None;
                }
                found
            }
            _ => None,
        };

        map.insert(
            spec.id.to_string(),
            ResolvedLanguage {
                spec,
                primary_bin,
                primary_name,
                secondary_bin,
            },
        );
    }

    map
}

pub fn find_language_by_id(id: &str) -> Option<&'static LanguageSpec> {
    LANGUAGES.iter().find(|spec| spec.id == id)
}

/// Map a file extension (case-insensitive, without leading dot) to a supported language ID.
pub fn language_id_from_extension(ext: &str) -> Option<&'static str> {
    match ext.trim_start_matches('.').to_ascii_lowercase().as_str() {
        "cpp" | "cc" | "cxx" | "hpp" | "hh" | "hxx" => Some("cpp"),
        "c" | "h" => Some("c"),
        "rs" => Some("rust"),
        "go" => Some("go"),
        "py" => Some("python"),
        "js" | "mjs" | "cjs" => Some("javascript"),
        "ts" | "mts" | "cts" => Some("typescript"),
        "php" => Some("php"),
        "swift" => Some("swift"),
        "java" => Some("java"),
        "kt" | "kts" => Some("kotlin"),
        "rb" => Some("ruby"),
        "sh" | "bash" | "zsh" => Some("shell"),
        _ => None,
    }
}

pub fn to_language_info_list(resolved: &HashMap<String, ResolvedLanguage>) -> Vec<LanguageInfo> {
    LANGUAGES
        .iter()
        .map(|spec| {
            let entry = resolved.get(spec.id);
            let tool = entry.and_then(|e| e.primary_name.clone());
            LanguageInfo {
                id: spec.id.to_string(),
                name: spec.name.to_string(),
                extension: spec.extension.to_string(),
                available: tool.is_some(),
                resolved_tool: tool,
                install_hint: spec.install_hint.to_string(),
                starter_code: spec.starter_code.to_string(),
            }
        })
        .collect()
}

/// Resolve per-tool CLI argument tweaks (e.g., `deno run`).
pub fn effective_run_args(
    tool_name: &str,
    base_args: &[&str],
    src: &str,
    dir: &str,
    class_name: &str,
) -> Vec<String> {
    let mut out = Vec::new();
    if tool_name == "deno" {
        out.push("run".to_string());
        out.push("--quiet".to_string());
    }
    for &arg in base_args {
        out.push(
            arg.replace("{src}", src)
                .replace("{dir}", dir)
                .replace("{class}", class_name),
        );
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn language_ids_and_extensions_are_unique() {
        let mut ids = HashSet::new();
        for lang in LANGUAGES {
            assert!(ids.insert(lang.id), "duplicate language id: {}", lang.id);
            assert!(!lang.extension.is_empty());
            assert!(!lang.candidates.is_empty());
            assert!(!lang.source_filename.is_empty());
        }
    }

    #[test]
    fn detects_standard_unix_shell() {
        let detected = detect_all();
        let shell = detected.get("shell").expect("shell language must exist");
        assert!(
            shell.primary_bin.is_some(),
            "zsh or bash should be found on macOS"
        );
    }

    #[test]
    fn maps_supported_extensions_to_language_ids() {
        assert_eq!(language_id_from_extension("c"), Some("c"));
        assert_eq!(language_id_from_extension("CPP"), Some("cpp"));
        assert_eq!(language_id_from_extension(".rs"), Some("rust"));
        assert_eq!(language_id_from_extension("kt"), Some("kotlin"));
        assert_eq!(language_id_from_extension("zsh"), Some("shell"));
        assert_eq!(language_id_from_extension("txt"), None);
    }
}
