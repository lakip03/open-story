use crate::save::atomic_write;
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use tauri::Manager;

const MAX_SESSION: usize = 64 * 1024; // T-01-10: trust-boundary sanity cap

/// Session filename = hex digest of the canonicalized project path (D-08). No
/// user-controlled path segment reaches the app-data write (T-01-09).
// ponytail: DefaultHasher collision = a lost cursor position (cheap); swap for a
// real digest (sha2) only if that ever bites.
fn digest(canonical: &Path) -> String {
    let mut h = DefaultHasher::new();
    canonical.hash(&mut h);
    format!("{:016x}.json", h.finish())
}

fn session_file(app: &tauri::AppHandle, project_path: &str) -> Result<PathBuf, String> {
    let canon = std::fs::canonicalize(project_path).map_err(|e| e.to_string())?;
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("session");
    Ok(dir.join(digest(&canon)))
}

/// Persist opaque editor state (cursor, window size, panel widths) keyed by project
/// path. JSON schema is owned by the webview — Rust never interprets it, so later
/// plans add keys with zero Rust changes (D-08).
#[tauri::command]
pub fn save_session(app: tauri::AppHandle, project_path: String, json: String) -> Result<(), String> {
    if json.len() > MAX_SESSION {
        return Err("Session payload too large.".into());
    }
    let file = session_file(&app, &project_path)?;
    if let Some(parent) = file.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    atomic_write(&file, json.as_bytes()).map_err(|e| e.to_string())
}

/// Load previously saved session JSON, or None on first open (D-08).
#[tauri::command]
pub fn load_session(app: tauri::AppHandle, project_path: String) -> Result<Option<String>, String> {
    let file = session_file(&app, &project_path)?;
    match std::fs::read_to_string(&file) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn digest_is_deterministic_and_path_specific() {
        let a = Path::new("/tmp/project-a");
        let b = Path::new("/tmp/project-b");
        assert_eq!(digest(a), digest(a));
        assert_ne!(digest(a), digest(b));
        assert!(digest(a).ends_with(".json"));
    }
}
