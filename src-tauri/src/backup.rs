use crate::save::atomic_write;
use std::path::{Path, PathBuf};

/// D-11: keep the newest N timestamped snapshots, delete older.
pub const MAX_BACKUPS: usize = 20;
const BAK_DIR: &str = ".bak";
const PREFIX: &str = "screenplay-";
const SUFFIX: &str = ".fountain";

/// The filename IS the metadata (D-11): sortable, filesystem-safe, minute resolution.
/// Local offset when available; `now_local()` fails under multithreaded test runs
/// (time-crate soundness guard) so we fall back to UTC — the format is identical.
fn timestamp() -> String {
    use time::macros::format_description;
    use time::OffsetDateTime;
    let now = OffsetDateTime::now_local().unwrap_or_else(|_| OffsetDateTime::now_utc());
    let fmt = format_description!("[year]-[month]-[day]T[hour]-[minute]");
    now.format(&fmt).unwrap_or_default()
}

fn backups_enabled(project_path: &Path) -> bool {
    std::fs::read_to_string(project_path.join("project.json"))
        .ok()
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        .and_then(|v| v.get("backups").and_then(|b| b.as_bool()))
        .unwrap_or(false)
}

/// Snapshot screenplay.fountain into `.bak/screenplay-<ts>.fountain`, then rotate.
/// No-op (Ok) when the manifest has backups:false — `.bak/` is never created (D-12).
/// A same-minute snapshot overwrites its predecessor — acceptable (D-11).
pub fn take_snapshot(project_path: &Path) -> std::io::Result<()> {
    if !backups_enabled(project_path) {
        return Ok(());
    }
    let bytes = std::fs::read(project_path.join("screenplay.fountain"))?;
    let bak_dir = project_path.join(BAK_DIR);
    std::fs::create_dir_all(&bak_dir)?;
    let dest = bak_dir.join(format!("{PREFIX}{}{SUFFIX}", timestamp()));
    atomic_write(&dest, &bytes)?; // a torn backup is a useless backup — reuse the crash-safe writer
    rotate_backups(&bak_dir)
}

/// Delete all but the newest `MAX_BACKUPS` snapshots. Candidates are ONLY files inside
/// the canonicalized `.bak` dir whose name matches the literal `screenplay-…​.fountain`
/// prefix/suffix — rotation provably cannot touch any foreign file (T-01-04).
pub fn rotate_backups(bak_dir: &Path) -> std::io::Result<()> {
    let canon = std::fs::canonicalize(bak_dir)?;
    let mut snaps: Vec<PathBuf> = std::fs::read_dir(&canon)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.is_file()
                && p.file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| n.starts_with(PREFIX) && n.ends_with(SUFFIX))
                    .unwrap_or(false)
        })
        .collect();
    snaps.sort(); // timestamp format is lexicographically sortable → ascending = oldest first
    let overflow = snaps.len().saturating_sub(MAX_BACKUPS);
    for p in &snaps[..overflow] {
        std::fs::remove_file(p)?;
    }
    Ok(())
}

/// Tauri command the webview calls on its ~10-minute editing timer (keeps background
/// scheduling out of Rust — no threads). Canonicalizes the path at the trust boundary.
#[tauri::command]
pub fn snapshot_backup(project_path: String) -> Result<(), String> {
    let dir = std::fs::canonicalize(&project_path).map_err(|e| e.to_string())?;
    take_snapshot(&dir).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seed_project(backups: bool) -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join("project.json"),
            format!(r#"{{"spec":"oscreenplay/1","title":"T","backups":{backups}}}"#),
        )
        .unwrap();
        std::fs::write(dir.path().join("screenplay.fountain"), b"Title: T\n\nFADE IN:\n").unwrap();
        dir
    }

    fn bak_snapshots(bak: &Path) -> Vec<String> {
        let mut v: Vec<String> = std::fs::read_dir(bak)
            .unwrap()
            .filter_map(|e| e.ok())
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|n| n.starts_with(PREFIX) && n.ends_with(SUFFIX))
            .collect();
        v.sort();
        v
    }

    #[test]
    fn snapshot_creates_timestamped_copy() {
        let proj = seed_project(true);
        take_snapshot(proj.path()).unwrap();

        let bak = proj.path().join(BAK_DIR);
        let snaps = bak_snapshots(&bak);
        assert_eq!(snaps.len(), 1);
        let name = &snaps[0];
        // screenplay-YYYY-MM-DDTHH-MM.fountain — the 16-char timestamp is the metadata.
        let ts = &name[PREFIX.len()..name.len() - SUFFIX.len()];
        assert_eq!(ts.len(), 16, "timestamp is YYYY-MM-DDTHH-MM");
        assert_eq!(&ts[10..11], "T");
        // bytes equal the source screenplay
        assert_eq!(
            std::fs::read(bak.join(name)).unwrap(),
            std::fs::read(proj.path().join("screenplay.fountain")).unwrap()
        );
    }

    #[test]
    fn respects_optout() {
        let proj = seed_project(false);
        take_snapshot(proj.path()).unwrap();
        assert!(!proj.path().join(BAK_DIR).exists(), ".bak must never be created when opted out");
    }

    #[test]
    fn rotation_keeps_newest_20() {
        let bak = tempfile::tempdir().unwrap();
        for i in 0..23u32 {
            let name = format!("{PREFIX}2026-07-12T{:02}-{:02}{SUFFIX}", i / 60, i % 60);
            std::fs::write(bak.path().join(name), b"x").unwrap();
        }
        rotate_backups(bak.path()).unwrap();
        let snaps = bak_snapshots(bak.path());
        assert_eq!(snaps.len(), MAX_BACKUPS);
        // newest 20 kept → 00-03..00-22; the 3 oldest (00-00..00-02) deleted.
        assert_eq!(snaps[0], format!("{PREFIX}2026-07-12T00-03{SUFFIX}"));
        assert_eq!(snaps[MAX_BACKUPS - 1], format!("{PREFIX}2026-07-12T00-22{SUFFIX}"));
    }

    #[test]
    fn rotation_never_touches_foreign_files() {
        let root = tempfile::tempdir().unwrap();
        let bak = root.path().join(BAK_DIR);
        std::fs::create_dir(&bak).unwrap();
        // 22 snapshots (over the cap) + one foreign file inside .bak
        for i in 0..22u32 {
            let name = format!("{PREFIX}2026-07-12T00-{:02}{SUFFIX}", i);
            std::fs::write(bak.join(name), b"x").unwrap();
        }
        std::fs::write(bak.join("notes.txt"), b"keep me").unwrap();
        // a screenplay-named file OUTSIDE .bak
        let outside = root.path().join("screenplay-2026-07-12T00-99.fountain");
        std::fs::write(&outside, b"outside").unwrap();

        rotate_backups(&bak).unwrap();

        assert!(bak.join("notes.txt").is_file(), "foreign file inside .bak survives");
        assert!(outside.is_file(), "screenplay-named file outside .bak survives");
        assert_eq!(bak_snapshots(&bak).len(), MAX_BACKUPS);
    }

    #[test]
    fn snapshot_on_open() {
        let base = tempfile::tempdir().unwrap();
        crate::project::create_project("Lighthouse".into(), base.path().to_string_lossy().into(), true)
            .unwrap();
        let dir = base.path().join("Lighthouse");
        crate::project::open_project(dir.to_string_lossy().into()).unwrap();
        assert_eq!(bak_snapshots(&dir.join(BAK_DIR)).len(), 1, "open snapshots once");
    }
}
