use std::io::Write;
use std::path::Path;
use tempfile::NamedTempFile;

/// Crash-safe write (FILE-06, RESEARCH Pattern 4): temp file in the SAME dir →
/// fsync → atomic rename. A partial file is never observable at `target`.
pub fn atomic_write(target: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let dir = target.parent().ok_or_else(|| {
        std::io::Error::new(std::io::ErrorKind::InvalidInput, "target has no parent")
    })?;
    let mut tmp = NamedTempFile::new_in(dir)?;
    tmp.write_all(bytes)?;
    tmp.as_file().sync_all()?; // fsync BEFORE rename
    // Windows: rename can fail transiently while AV/indexer holds the destination
    // (RESEARCH Pattern 4 caveat). Retry a few times before surfacing the error.
    for attempt in 0..3 {
        match tmp.persist(target) {
            Ok(_) => return Ok(()),
            Err(e) if attempt < 2 => {
                tmp = e.file;
                std::thread::sleep(std::time::Duration::from_millis(50));
            }
            Err(e) => return Err(e.error),
        }
    }
    unreachable!()
}

/// Save the screenplay text. Trust boundary (T-01-01): canonicalize the path and
/// require it to be a project folder; the child filename is hardcoded, never input.
#[tauri::command]
pub fn save_screenplay(project_path: String, text: String) -> Result<(), String> {
    let dir = std::fs::canonicalize(&project_path).map_err(|e| format!("Cannot save: {e}"))?;
    if !dir.is_dir() || !dir.join("project.json").is_file() {
        return Err("Not a valid project folder.".into());
    }
    atomic_write(&dir.join("screenplay.fountain"), text.as_bytes()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atomic_replaces_existing() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("f.txt");
        std::fs::write(&target, b"old").unwrap();

        atomic_write(&target, b"new content").unwrap();
        assert_eq!(std::fs::read(&target).unwrap(), b"new content");

        // No leftover temp files in the parent dir after a successful persist.
        let leftovers = std::fs::read_dir(dir.path()).unwrap().count();
        assert_eq!(leftovers, 1, "only the target file should remain");
    }
}
