use crate::save::atomic_write;
use serde::{Deserialize, Serialize};
use std::path::Path;

const SPEC: &str = "oscreenplay/1";
const MAX_FOUNTAIN: u64 = 32 * 1024 * 1024; // T-01-05
const MAX_JSON: u64 = 1024 * 1024; // T-01-05

/// project.json manifest. Known keys serialize in declaration order; unknown keys
/// round-trip opaquely via `extra` so future formats survive an open→save (FILE-03,
/// FILE-07, T-01-06). serde_json's `preserve_order` keeps `extra` insertion order.
#[derive(Serialize, Deserialize, Clone)]
pub struct ProjectManifest {
    pub spec: String,
    pub title: String,
    pub backups: bool, // D-12: persisted so the folder self-describes
    #[serde(flatten)]
    pub extra: serde_json::Map<String, serde_json::Value>,
}

/// Result of create/open — the folder path plus the text to mount in the editor.
#[derive(Serialize)]
pub struct ProjectLoad {
    pub path: String,
    pub text: String,
    pub manifest: ProjectManifest,
}

/// THE single manifest serializer (Pitfall 7): pretty-print + one trailing newline,
/// everywhere. Any other path producing project.json bytes is a bug.
fn manifest_bytes(m: &ProjectManifest) -> Result<String, serde_json::Error> {
    let mut s = serde_json::to_string_pretty(m)?;
    s.push('\n');
    Ok(s)
}

/// The one writer of project.json — hardcoded filename, atomic write.
fn write_manifest(dir: &Path, m: &ProjectManifest) -> Result<(), String> {
    let bytes = manifest_bytes(m).map_err(|e| e.to_string())?;
    atomic_write(&dir.join("project.json"), bytes.as_bytes()).map_err(|e| e.to_string())
}

fn read_capped(path: &Path, max: u64, label: &str) -> Result<String, String> {
    let meta = std::fs::metadata(path).map_err(|_| format!("Missing {label}."))?;
    if meta.len() > max {
        return Err(format!("{label} is too large to open."));
    }
    std::fs::read_to_string(path).map_err(|e| format!("Cannot read {label}: {e}"))
}

/// Create a plain (extensionless) project folder with project.json + a seeded
/// screenplay.fountain title stub (D-05, D-06, D-07). Errors if it already exists.
#[tauri::command]
pub fn create_project(name: String, location: String, backups: bool) -> Result<ProjectLoad, String> {
    // Trust boundary: `name` becomes a folder name — reject separators/traversal.
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed == "."
        || trimmed == ".."
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains('\0')
    {
        return Err("Please choose a project name without slashes.".into());
    }
    let loc = std::fs::canonicalize(&location).map_err(|e| format!("Location not found: {e}"))?;
    let dir = loc.join(trimmed);
    if dir.exists() {
        return Err(format!("A folder named \"{trimmed}\" already exists here."));
    }
    std::fs::create_dir(&dir).map_err(|e| e.to_string())?;

    let manifest = ProjectManifest {
        spec: SPEC.into(),
        title: trimmed.into(),
        backups,
        extra: serde_json::Map::new(),
    };
    write_manifest(&dir, &manifest)?;

    let text = format!("Title: {trimmed}\nAuthor:\n\n"); // D-07 stub
    atomic_write(&dir.join("screenplay.fountain"), text.as_bytes()).map_err(|e| e.to_string())?;

    Ok(ProjectLoad {
        path: dir.to_string_lossy().into_owned(),
        text,
        manifest,
    })
}

/// Open an existing project folder: parse project.json, read the Fountain text.
/// Canonicalizes and size-caps every read; returns Err strings, never panics (T-01-05).
#[tauri::command]
pub fn open_project(path: String) -> Result<ProjectLoad, String> {
    let dir = std::fs::canonicalize(&path).map_err(|e| format!("Cannot open folder: {e}"))?;
    if !dir.is_dir() {
        return Err("That is not a project folder.".into());
    }
    let manifest_str = read_capped(&dir.join("project.json"), MAX_JSON, "project.json")?;
    let manifest: ProjectManifest =
        serde_json::from_str(&manifest_str).map_err(|e| format!("project.json is not valid: {e}"))?;
    let text = read_capped(&dir.join("screenplay.fountain"), MAX_FOUNTAIN, "screenplay.fountain")?;
    // Snapshot-on-open (D-11) — best-effort: a failed backup must never block opening
    // the writer's work (e.g. read-only .bak). No-op when backups is off (D-12).
    let _ = crate::backup::take_snapshot(&dir);
    Ok(ProjectLoad {
        path: dir.to_string_lossy().into_owned(),
        text,
        manifest,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn create_then_open() {
        let base = tempfile::tempdir().unwrap();
        let created =
            create_project("Lighthouse".into(), base.path().to_string_lossy().into(), true).unwrap();

        let dir = base.path().join("Lighthouse");
        assert!(dir.join("project.json").is_file());
        assert!(dir.join("screenplay.fountain").is_file());
        assert_eq!(
            std::fs::read_to_string(dir.join("screenplay.fountain")).unwrap(),
            "Title: Lighthouse\nAuthor:\n\n"
        );
        assert_eq!(created.text, "Title: Lighthouse\nAuthor:\n\n");

        let opened = open_project(dir.to_string_lossy().into()).unwrap();
        assert_eq!(opened.text, "Title: Lighthouse\nAuthor:\n\n");
        assert_eq!(opened.manifest.spec, "oscreenplay/1");
        assert!(opened.manifest.backups);
    }

    #[test]
    fn manifest_roundtrip() {
        // Unknown key interleaved between known keys.
        let input = r#"{
  "spec": "oscreenplay/1",
  "futureKey": {
    "nested": true
  },
  "title": "Lighthouse",
  "backups": true
}"#;
        let m: ProjectManifest = serde_json::from_str(input).unwrap();
        let out = manifest_bytes(&m).unwrap();

        // Stable form: known keys in declaration order, then unknown keys.
        let expected = "{\n  \"spec\": \"oscreenplay/1\",\n  \"title\": \"Lighthouse\",\n  \"backups\": true,\n  \"futureKey\": {\n    \"nested\": true\n  }\n}\n";
        assert_eq!(out, expected);
        assert!(m.extra.contains_key("futureKey"));

        // parse → serialize → parse is a fixpoint.
        let m2: ProjectManifest = serde_json::from_str(&out).unwrap();
        assert_eq!(manifest_bytes(&m2).unwrap(), out);
    }

    #[test]
    fn roundtrip_noop() {
        let base = tempfile::tempdir().unwrap();
        create_project("Lighthouse".into(), base.path().to_string_lossy().into(), true).unwrap();
        let dir = base.path().join("Lighthouse");

        let opened = open_project(dir.to_string_lossy().into()).unwrap();
        let before = std::fs::read(dir.join("screenplay.fountain")).unwrap();
        crate::save::save_screenplay(dir.to_string_lossy().into(), opened.text).unwrap();
        let after = std::fs::read(dir.join("screenplay.fountain")).unwrap();
        assert_eq!(before, after, "no-op save must be byte-identical");
    }

    #[test]
    fn rejects_bad_path() {
        let base = tempfile::tempdir().unwrap(); // exists, but no project.json
        let err = open_project(base.path().to_string_lossy().into());
        assert!(err.is_err());
    }
}
