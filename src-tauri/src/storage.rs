use crate::languages::LANGUAGES;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScratchSheet {
    pub id: String,
    pub title: String,
    pub language_id: String,
    pub code: String,
    pub stdin: String,
    pub updated_at: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file_path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub saved_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceMeta {
    pub active_sheet_id: Option<String>,
    pub sheet_order: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceData {
    pub active_sheet_id: String,
    pub sheets: Vec<ScratchSheet>,
}

pub struct ScratchStore {
    root_dir: PathBuf,
}

impl ScratchStore {
    pub fn new(root_dir: PathBuf) -> std::io::Result<Self> {
        std::fs::create_dir_all(root_dir.join("sheets"))?;
        Ok(Self { root_dir })
    }

    fn meta_path(&self) -> PathBuf {
        self.root_dir.join("workspace.json")
    }

    fn sheet_path(&self, id: &str) -> Result<PathBuf, String> {
        // Prevent path traversal from malformed sheet IDs.
        if id.is_empty()
            || !id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Err(format!("Invalid sheet id: {id}"));
        }
        Ok(self.root_dir.join("sheets").join(format!("{id}.json")))
    }

    fn load_meta(&self) -> WorkspaceMeta {
        let Ok(bytes) = std::fs::read(self.meta_path()) else {
            return WorkspaceMeta::default();
        };
        serde_json::from_slice(&bytes).unwrap_or_default()
    }

    fn save_meta(&self, meta: &WorkspaceMeta) -> Result<(), String> {
        atomic_write_json(&self.meta_path(), meta)
    }

    pub fn load_workspace(&self) -> Result<WorkspaceData, String> {
        let mut meta = self.load_meta();
        let sheets_dir = self.root_dir.join("sheets");
        let mut by_id = std::collections::HashMap::new();

        if let Ok(entries) = std::fs::read_dir(&sheets_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) != Some("json") {
                    continue;
                }
                if let Ok(bytes) = std::fs::read(&path) {
                    if let Ok(sheet) = serde_json::from_slice::<ScratchSheet>(&bytes) {
                        by_id.insert(sheet.id.clone(), sheet);
                    }
                }
            }
        }

        if by_id.is_empty() {
            let default_lang = &LANGUAGES[0];
            let initial = ScratchSheet {
                id: "sheet-1".to_string(),
                title: "Scratch 1".to_string(),
                language_id: default_lang.id.to_string(),
                code: default_lang.starter_code.to_string(),
                stdin: String::new(),
                updated_at: now_millis(),
                file_path: None,
                saved_code: None,
            };
            self.save_sheet(&initial)?;
            meta.sheet_order = vec![initial.id.clone()];
            meta.active_sheet_id = Some(initial.id.clone());
            self.save_meta(&meta)?;
            return Ok(WorkspaceData {
                active_sheet_id: initial.id.clone(),
                sheets: vec![initial],
            });
        }

        let mut sheets = Vec::with_capacity(by_id.len());
        for id in &meta.sheet_order {
            if let Some(sheet) = by_id.remove(id) {
                sheets.push(sheet);
            }
        }

        let mut remaining: Vec<ScratchSheet> = by_id.into_values().collect();
        remaining.sort_by_key(|s| s.updated_at);
        sheets.extend(remaining);

        let active_sheet_id = meta
            .active_sheet_id
            .filter(|id| sheets.iter().any(|s| &s.id == id))
            .unwrap_or_else(|| sheets[0].id.clone());

        meta.sheet_order = sheets.iter().map(|s| s.id.clone()).collect();
        meta.active_sheet_id = Some(active_sheet_id.clone());
        let _ = self.save_meta(&meta);

        Ok(WorkspaceData {
            active_sheet_id,
            sheets,
        })
    }

    pub fn save_sheet(&self, sheet: &ScratchSheet) -> Result<(), String> {
        let path = self.sheet_path(&sheet.id)?;
        atomic_write_json(&path, sheet)?;

        let mut meta = self.load_meta();
        if !meta.sheet_order.iter().any(|id| id == &sheet.id) {
            meta.sheet_order.push(sheet.id.clone());
            self.save_meta(&meta)?;
        }
        Ok(())
    }

    pub fn delete_sheet(&self, id: &str) -> Result<(), String> {
        let path = self.sheet_path(id)?;
        if path.exists() {
            std::fs::remove_file(&path).map_err(|e| format!("Failed to delete sheet {id}: {e}"))?;
        }
        let mut meta = self.load_meta();
        meta.sheet_order.retain(|item| item != id);
        if meta.active_sheet_id.as_deref() == Some(id) {
            meta.active_sheet_id = meta.sheet_order.first().cloned();
        }
        self.save_meta(&meta)
    }

    pub fn set_active_sheet(&self, id: &str) -> Result<(), String> {
        let _ = self.sheet_path(id)?;
        let mut meta = self.load_meta();
        meta.active_sheet_id = Some(id.to_string());
        self.save_meta(&meta)
    }

    pub fn resolve_reveal_target(&self, sheet_id: Option<&str>) -> Result<(PathBuf, bool), String> {
        if let Some(id) = sheet_id {
            let json_path = self.sheet_path(id)?;
            if let Ok(bytes) = std::fs::read(&json_path) {
                if let Ok(sheet) = serde_json::from_slice::<ScratchSheet>(&bytes) {
                    if let Some(ref fp) = sheet.file_path {
                        let linked = PathBuf::from(fp);
                        if linked.exists() {
                            return Ok((linked, true));
                        }
                    }
                }
            }
            if json_path.exists() {
                return Ok((json_path, true));
            }
        }
        let sheets_dir = self.root_dir.join("sheets");
        std::fs::create_dir_all(&sheets_dir)
            .map_err(|e| format!("Failed to access {}: {e}", sheets_dir.display()))?;
        Ok((sheets_dir, false))
    }
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn atomic_write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let bytes =
        serde_json::to_vec_pretty(value).map_err(|e| format!("JSON serialization error: {e}"))?;
    let parent = path
        .parent()
        .ok_or_else(|| "Target path has no parent directory".to_string())?;
    std::fs::create_dir_all(parent)
        .map_err(|e| format!("Failed to create directory {}: {e}", parent.display()))?;

    let tmp_name = format!(
        ".{}.tmp-{}",
        path.file_name().and_then(|n| n.to_str()).unwrap_or("file"),
        std::process::id()
    );
    let tmp_path = parent.join(tmp_name);
    std::fs::write(&tmp_path, bytes)
        .map_err(|e| format!("Failed to write temp file {}: {e}", tmp_path.display()))?;
    std::fs::rename(&tmp_path, path)
        .map_err(|e| format!("Failed to commit file {}: {e}", path.display()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_store_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "scratchpad-store-test-{name}-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn creates_default_sheet_and_persists_updates() {
        let dir = temp_store_dir("roundtrip");
        let store = ScratchStore::new(dir.clone()).unwrap();

        let ws = store.load_workspace().unwrap();
        assert_eq!(ws.sheets.len(), 1);
        assert_eq!(ws.active_sheet_id, ws.sheets[0].id);

        let second = ScratchSheet {
            id: "sheet-2".to_string(),
            title: "Math Test".to_string(),
            language_id: "python".to_string(),
            code: "print(2 + 2)\n".to_string(),
            stdin: "input".to_string(),
            updated_at: 999,
            file_path: None,
            saved_code: None,
        };
        store.save_sheet(&second).unwrap();
        store.set_active_sheet("sheet-2").unwrap();

        let ws2 = store.load_workspace().unwrap();
        assert_eq!(ws2.sheets.len(), 2);
        assert_eq!(ws2.active_sheet_id, "sheet-2");
        assert_eq!(ws2.sheets[1], second);

        store.delete_sheet("sheet-2").unwrap();
        let ws3 = store.load_workspace().unwrap();
        assert_eq!(ws3.sheets.len(), 1);
        assert_eq!(ws3.active_sheet_id, "sheet-1");

        let (reveal_file, is_file) = store.resolve_reveal_target(Some("sheet-1")).unwrap();
        assert!(is_file);
        assert!(reveal_file.ends_with("sheet-1.json"));

        let (fallback_dir, is_file_missing) = store.resolve_reveal_target(Some("missing")).unwrap();
        assert!(!is_file_missing);
        assert!(fallback_dir.ends_with("sheets"));

        let _ = std::fs::remove_dir_all(&dir);
    }
}
