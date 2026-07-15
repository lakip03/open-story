import { writable } from "svelte/store";

// App-global user preferences. Reusable: add a new preference by adding one key to
// Settings + DEFAULTS — nothing else changes.
export interface Settings {
  hideForcingMarks: boolean;
}

// Default ON: hide the leading forcing mark on every line (the always-hide the debug
// session prescribes — the author's complaint was the reveal-on-caret behavior).
const DEFAULTS: Settings = { hideForcingMarks: true };

const KEY = "os-settings";

// ponytail: localStorage is the global-preference store — Tauri v2's webview persists it
// across restarts, zero deps, zero Rust. Upgrade path: move to the Rust app-data store only
// if a preference must be shared with the Rust side.
function load(): Settings {
  // Trust-boundary guard (T-01-11): a corrupt/oversized/absent value — or a node env
  // (vitest) where localStorage is undefined — degrades to defaults instead of crashing.
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "");
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = writable<Settings>(load());

settings.subscribe((s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* no-op: read-only or unavailable storage must not break the app */
  }
});
