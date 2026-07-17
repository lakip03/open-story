<script lang="ts">
  import { onMount } from "svelte";
  import { EditorView, keymap } from "@codemirror/view";
  import { Prec, StateEffect } from "@codemirror/state";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { PhysicalSize } from "@tauri-apps/api/dpi";
  import { createEditor } from "./lib/editor/setup";
  import WelcomeScreen from "./lib/components/WelcomeScreen.svelte";
  import StatusBar from "./lib/components/StatusBar.svelte";
  import SaveErrorBanner from "./lib/components/SaveErrorBanner.svelte";
  import SceneNavigator, {
    navigatorOpen,
    toggleNavigator,
  } from "./lib/components/SceneNavigator.svelte";
  import FindReplacePanel from "./lib/components/FindReplacePanel.svelte";
  import SettingsPanel from "./lib/components/SettingsPanel.svelte";
  import { hideForcingMarks, hideMarksCompartment } from "./lib/editor/decorations";
  import { settings } from "./lib/settings";
  import {
    setProjectPath,
    markDirty,
    flush,
    loadSession,
    saveSession,
    startBackupTimer,
    stopBackupTimer,
    pickFolder,
    openProject,
    type ProjectLoad,
  } from "./lib/ipc";
  import { classifyDoc, buildSceneIndex } from "./lib/editor/classify";

  let host = $state<HTMLDivElement | undefined>();
  let loaded = $state<ProjectLoad | null>(null);
  // $state so SceneNavigator receives the view reactively once it's created.
  let view = $state<EditorView | undefined>();
  let navWidth = $state(260); // px; restored from + persisted to the session (D-08)
  let findMode = $state<"find" | "replace" | null>(null); // find/replace panel (EDIT-09)

  function closeFind(): void {
    findMode = null; // panel clears its own highlight on unmount
    view?.focus();
  }

  // Mount the editor ONCE, after a project loads (RESEARCH anti-pattern: never rebuild
  // reactively — it wipes undo history). The `!view` guard makes this create-once.
  $effect(() => {
    if (loaded && host && !view) {
      view = createEditor(host, loaded.text);
      view.dispatch({ selection: { anchor: view.state.doc.length } }); // cursor at end (D-07)
      // Autosave triggers appended here (not in setup.ts — owned by plan 01-03 this wave):
      // edits mark dirty; Cmd/Ctrl+S flushes immediately (D-09/D-10).
      view.dispatch({
        effects: StateEffect.appendConfig.of([
          EditorView.updateListener.of((u) => {
            if (u.docChanged) markDirty(u.state.doc.toString());
          }),
          Prec.highest(
            keymap.of([{ key: "Mod-s", run: () => (void flush(), true) }]),
          ),
        ]),
      });
      view.focus();
      // Restore where the writer left off (D-08), then start the rolling-backup timer.
      void hydrate(loaded.path);
      startBackupTimer();
    }
  });

  // Reopen puts the writer back where they were: cursor position and window size come
  // from the OS app-data dir (D-08) — the project folder itself stays authored-only.
  async function hydrate(path: string): Promise<void> {
    const s = await loadSession(path);
    if (!s || !view) return;
    if (s.navigatorWidth) navWidth = s.navigatorWidth;
    const cursor = Math.min(Math.max(s.cursor, 0), view.state.doc.length); // clamp to doc
    view.dispatch({ selection: { anchor: cursor }, scrollIntoView: true });
    if (s.windowSize) {
      const [w, h] = s.windowSize;
      await getCurrentWindow().setSize(new PhysicalSize(w, h));
    }
  }

  // Snapshot the volatile state (grows opaquely in later plans — cursor + window now).
  async function persistSession(): Promise<void> {
    const path = loaded?.path;
    if (!path || !view) return;
    const size = await getCurrentWindow().innerSize();
    await saveSession(path, {
      cursor: view.state.selection.main.head,
      windowSize: [size.width, size.height],
      navigatorWidth: navWidth,
    });
  }

  // Drag the divider to resize the navigator (clamped); width persists on blur/close.
  function startResize(e: PointerEvent): void {
    e.preventDefault();
    const move = (ev: PointerEvent) =>
      (navWidth = Math.min(480, Math.max(160, ev.clientX)));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  // KEY-01 — one capture-phase keydown handler for every app-level shortcut (RESEARCH
  // Open Question 3: webview keydown, not native menus, for Phase 1). Capture phase +
  // stopPropagation so combos the editor's CM keymap also binds (e.g. Mod-ArrowUp/Down =
  // doc start/end) never double-fire. Mod = Cmd on macOS, Ctrl elsewhere.
  // ponytail: webview keydown; native menu accelerators are a later-phase polish upgrade.
  // Registered combos: Esc (close find), Mod-f (find), Mod-Alt-f/Ctrl-h (replace),
  //   Mod-n (new), Mod-o (open), Mod-\ (navigator), Mod-Up/Down (prev/next scene).
  // Editor keeps: Tab/Enter/Mod-e (01-04), Mod-s (01-02), undo/redo (CM defaults).
  const isMac = navigator.platform.toLowerCase().includes("mac");
  function handleKey(e: KeyboardEvent): void {
    if (!loaded) return; // WelcomeScreen owns its own buttons
    const mod = isMac ? e.metaKey : e.ctrlKey;
    const take = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    const k = e.key.toLowerCase();

    if (e.key === "Escape" && findMode) return take(), closeFind();
    if (mod && !e.altKey && !e.shiftKey && k === "f") return take(), void (findMode = "find");
    if (mod && isMac && e.altKey && k === "f") return take(), void (findMode = "replace");
    if (mod && !isMac && k === "h") return take(), void (findMode = "replace");
    if (mod && k === "n") return take(), void newProject();
    if (mod && k === "o") return take(), void openFolderShortcut();
    if (mod && e.key === "\\") return take(), void toggleNavigator();
    if (mod && e.key === "ArrowDown") return take(), void jumpScene(1);
    if (mod && e.key === "ArrowUp") return take(), void jumpScene(-1);
  }

  // New/open swap the project: flush + tear the editor down so the create-once $effect
  // re-mounts for the next doc. New routes through WelcomeScreen (Create + Open live
  // there); Open goes straight to the native picker.
  async function newProject(): Promise<void> {
    await flush();
    stopBackupTimer();
    view?.destroy();
    view = undefined;
    loaded = null;
  }

  async function openFolderShortcut(): Promise<void> {
    const picked = await pickFolder();
    if (!picked) return;
    await flush();
    stopBackupTimer();
    const p = await openProject(picked);
    view?.destroy();
    view = undefined;
    setProjectPath(p.path);
    loaded = p;
  }

  // Jump to the next/previous scene heading relative to the cursor, using the ONE scene
  // model (buildSceneIndex over classifyDoc) — no second scene index. No-op at the edges.
  function jumpScene(dir: 1 | -1): void {
    if (!view) return;
    const lines = view.state.doc.toString().split("\n");
    const { scenes } = buildSceneIndex(classifyDoc(lines), lines);
    if (!scenes.length) return;
    const cur = view.state.doc.lineAt(view.state.selection.main.head).number;
    const target =
      dir > 0 ? scenes.find((s) => s.line > cur) : [...scenes].reverse().find((s) => s.line < cur);
    if (!target) return;
    const pos = view.state.doc.line(target.line).from;
    view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: "center" }),
    });
    view.focus();
  }

  // Apply the persisted "Hide forcing marks" preference to the live editor: runs once
  // the view mounts (initial persisted value) and on every toggle — reconfiguring the
  // compartment (seeded true in baseExtensions, 01-11) with no reload.
  $effect(() => {
    const hide = $settings.hideForcingMarks;
    if (view) {
      view.dispatch({
        effects: hideMarksCompartment.reconfigure(hideForcingMarks.of(hide)),
      });
    }
  });

  $effect(() => () => view?.destroy());

  // Window lifecycle: flush on blur, and flush-then-close on quit so the final write
  // never races the exit (RESEARCH Pattern 7 / Pitfall 5). Close goes through Tauri's
  // onCloseRequested, never the web unload event, and never a dirty-document dialog (D-10).
  onMount(() => {
    const win = getCurrentWindow();
    const unlisten: Array<() => void> = [];
    win
      .onFocusChanged(({ payload: focused }) => {
        if (!focused) {
          void flush();
          void persistSession(); // save cursor/window on blur alongside the text (D-08)
        }
      })
      .then((u) => unlisten.push(u));
    win
      .onCloseRequested(async (e) => {
        e.preventDefault();
        stopBackupTimer();
        await flush();
        await persistSession(); // final session snapshot before the window goes away
        await win.destroy();
      })
      .then((u) => unlisten.push(u));
    return () => unlisten.forEach((u) => u());
  });
</script>

<svelte:window onkeydowncapture={handleKey} />

{#if !loaded}
  <WelcomeScreen
    onProject={(p) => {
      setProjectPath(p.path);
      loaded = p;
    }}
  />
{:else}
  <div class="app">
    {#if findMode && view}
      <FindReplacePanel {view} mode={findMode} onClose={closeFind} />
    {/if}
    <div class="body">
      {#if $navigatorOpen}
        <div class="nav-wrap" style="width: {navWidth}px">
          <button class="nav-hide" aria-label="Hide scene navigator" onclick={toggleNavigator}>
            ‹
          </button>
          <SceneNavigator {view} />
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="resizer" onpointerdown={startResize}></div>
        </div>
      {:else}
        <button class="nav-show" aria-label="Show scene navigator" onclick={toggleNavigator}>
          ›
        </button>
      {/if}
      <main class="field"><div class="mount" bind:this={host}></div></main>
    </div>
    <SaveErrorBanner />
    <div class="footer">
      <StatusBar />
      <SettingsPanel />
    </div>
  </div>
{/if}

<style>
  :global(body) {
    margin: 0;
    font-family: var(--font-ui);
  }
  .app {
    height: 100vh;
    display: flex;
    flex-direction: column;
  }
  .body {
    flex: 1;
    display: flex;
    min-height: 0;
  }
  /* StatusBar fills the row; the settings gear sits at the trailing edge, same chrome. */
  .footer {
    display: flex;
    align-items: stretch;
    background: var(--color-chrome);
    border-top: 1px solid var(--color-border);
  }
  .footer :global(.status) {
    flex: 1;
    border-top: none;
  }
  .nav-wrap {
    position: relative;
    flex-shrink: 0;
    border-right: 1px solid var(--color-border);
    /* Panel show/hide ≤150ms ease-out (UI-SPEC Motion). */
    transition: width 150ms ease-out;
  }
  .resizer {
    position: absolute;
    top: 0;
    right: -3px;
    width: 6px;
    height: 100%;
    cursor: col-resize;
    z-index: 1;
  }
  .nav-hide,
  .nav-show {
    position: absolute;
    top: var(--space-sm);
    z-index: 2;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    background: none;
    color: var(--color-ink-muted);
    font-size: 15px;
    line-height: 1;
    cursor: pointer;
  }
  .nav-hide {
    right: var(--space-xs);
  }
  .nav-show {
    align-self: flex-start;
    margin: var(--space-sm) 0 0 var(--space-xs);
  }
  @media (prefers-reduced-motion: reduce) {
    .nav-wrap {
      transition: none;
    }
  }
  .field {
    flex: 1;
    overflow: auto;
    background: var(--color-chrome);
    display: flex;
    justify-content: center;
    padding: var(--space-xl);
  }
  .mount {
    align-self: flex-start;
  }
</style>
