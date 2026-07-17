// Typed wrappers over the Rust persistence commands (project.rs / save.rs) plus the
// native folder picker. Tauri v2 maps JS camelCase args → Rust snake_case params.
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { writable } from "svelte/store";

export interface ProjectManifest {
  spec: string;
  title: string;
  backups: boolean;
  [key: string]: unknown; // unknown keys survive the round-trip (FILE-03)
}

export interface ProjectLoad {
  path: string;
  text: string;
  manifest: ProjectManifest;
}

export function createProject(
  name: string,
  location: string,
  backups: boolean,
): Promise<ProjectLoad> {
  return invoke("create_project", { name, location, backups });
}

export function openProject(path: string): Promise<ProjectLoad> {
  return invoke("open_project", { path });
}

export function saveScreenplay(projectPath: string, text: string): Promise<void> {
  return invoke("save_screenplay", { projectPath, text });
}

/** Native OS folder picker (D-06). Returns the chosen path, or null if cancelled. */
export function pickFolder(defaultPath?: string): Promise<string | null> {
  return open({ directory: true, defaultPath }) as Promise<string | null>;
}

// --- Session state in app-data (D-08) + rolling-backup timer (D-11) ---
// Opaque JSON to Rust — the webview owns this schema, so later plans add keys
// (e.g. navigator width in 01-06) with zero Rust changes.
export interface SessionState {
  cursor: number;
  windowSize?: [number, number];
  navigatorWidth?: number;
}

export async function loadSession(projectPath: string): Promise<SessionState | null> {
  const json = await invoke<string | null>("load_session", { projectPath });
  return json ? (JSON.parse(json) as SessionState) : null;
}

export function saveSession(projectPath: string, state: SessionState): Promise<void> {
  return invoke("save_session", { projectPath, json: JSON.stringify(state) });
}

/** Snapshot the screenplay into .bak/ (no-op when backups opted out — Rust decides). */
export function snapshotBackup(projectPath: string): Promise<void> {
  return invoke("snapshot_backup", { projectPath });
}

const BACKUP_INTERVAL_MS = 600_000; // D-11: ~10 min snapshot cadence while editing
let backupTimer: ReturnType<typeof setInterval> | null = null;
let editedSinceBackup = false; // only snapshot when the doc actually changed

/** Start the rolling-backup interval for the open project; snapshots only when edits
 *  occurred since the last tick (D-11). Idempotent — clears any prior timer. */
export function startBackupTimer(): void {
  stopBackupTimer();
  backupTimer = setInterval(() => {
    const path = currentPath;
    if (path && editedSinceBackup) {
      editedSinceBackup = false;
      void snapshotBackup(path);
    }
  }, BACKUP_INTERVAL_MS);
}

export function stopBackupTimer(): void {
  if (backupTimer) clearInterval(backupTimer);
  backupTimer = null;
}

// The open project's folder path — saves target it. Set on create/open.
let currentPath: string | null = null;
export function setProjectPath(p: string): void {
  currentPath = p;
}
export function getProjectPath(): string | null {
  return currentPath;
}

// --- Autosave lifecycle (D-09/D-10, RESEARCH Pattern 7, Pitfall 5) ---
// A store (not a rune) so a plain .ts module can expose reactive status to Svelte.
export type SaveStatus = "saved" | "saving" | "error";
export const saveStatus = writable<SaveStatus>("saved");

const DEBOUNCE_MS = 1000; // D-09: ~1s idle
// ponytail: one setTimeout/clearTimeout pair, no scheduling abstraction (Don't Hand-Roll).
let timer: ReturnType<typeof setTimeout> | null = null;
let dirtyText: string | null = null; // latest unsaved text; null = clean
let saving = false; // one in-flight save at a time (Pitfall 5)

/** Editor changed — remember the latest text and (re)arm the idle debounce. */
export function markDirty(text: string): void {
  dirtyText = text;
  editedSinceBackup = true; // D-11: the next backup tick has something to snapshot
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, DEBOUNCE_MS);
}

/** Save now if dirty; no-op when clean (D-10). Serializes concurrent saves with
 *  last-write-wins; on failure the unsaved text is retained for retry. */
export async function flush(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (dirtyText === null) return; // clean → nothing to write
  if (saving) return; // in-flight save will drain the latest text below
  const path = currentPath;
  if (!path) return;

  saving = true;
  saveStatus.set("saving");
  try {
    // Drain: a change that lands mid-save re-queues here (last-write-wins).
    while (dirtyText !== null) {
      const text = dirtyText;
      await saveScreenplay(path, text);
      if (dirtyText === text) dirtyText = null; // keep newer text if it arrived
    }
    saveStatus.set("saved");
  } catch {
    saveStatus.set("error"); // dirtyText still holds the unsaved text for retry
  } finally {
    saving = false;
  }
}
