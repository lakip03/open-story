// Typed wrappers over the Rust persistence commands (project.rs / save.rs) plus the
// native folder picker. Tauri v2 maps JS camelCase args → Rust snake_case params.
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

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

// The open project's folder path — saves target it. Set on create/open.
let currentPath: string | null = null;
export function setProjectPath(p: string): void {
  currentPath = p;
}
export function getProjectPath(): string | null {
  return currentPath;
}
