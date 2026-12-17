mod languages;
mod runner;
mod storage;

use languages::{detect_all, to_language_info_list, LanguageInfo, ResolvedLanguage};
use runner::{execute_code, RunEvent, RunState};
use std::collections::HashMap;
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
            open_saved_location,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Scratchpad");
}
