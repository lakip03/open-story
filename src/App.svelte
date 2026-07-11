<script lang="ts">
  import { onMount } from "svelte";
  import { EditorView, keymap } from "@codemirror/view";
  import { Prec, StateEffect } from "@codemirror/state";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { createEditor } from "./lib/editor/setup";
  import WelcomeScreen from "./lib/components/WelcomeScreen.svelte";
  import StatusBar from "./lib/components/StatusBar.svelte";
  import SaveErrorBanner from "./lib/components/SaveErrorBanner.svelte";
  import { setProjectPath, markDirty, flush, type ProjectLoad } from "./lib/ipc";

  let host = $state<HTMLDivElement | undefined>();
  let loaded = $state<ProjectLoad | null>(null);
  let view: EditorView | undefined;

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
        if (!focused) void flush();
      })
      .then((u) => unlisten.push(u));
    win
      .onCloseRequested(async (e) => {
        e.preventDefault();
        await flush();
        await win.destroy();
      })
      .then((u) => unlisten.push(u));
    return () => unlisten.forEach((u) => u());
  });
</script>

{#if !loaded}
  <WelcomeScreen
    onProject={(p) => {
      setProjectPath(p.path);
      loaded = p;
    }}
  />
{:else}
  <div class="app">
    <main class="field"><div class="mount" bind:this={host}></div></main>
    <SaveErrorBanner />
    <StatusBar />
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
