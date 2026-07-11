<script lang="ts">
  import type { EditorView } from "@codemirror/view";
  import { createEditor } from "./lib/editor/setup";
  import WelcomeScreen from "./lib/components/WelcomeScreen.svelte";
  import { setProjectPath, type ProjectLoad } from "./lib/ipc";

  let host = $state<HTMLDivElement | undefined>();
  let loaded = $state<ProjectLoad | null>(null);
  let view: EditorView | undefined;

  // Mount the editor ONCE, after a project loads (RESEARCH anti-pattern: never rebuild
  // reactively — it wipes undo history). The `!view` guard makes this create-once.
  $effect(() => {
    if (loaded && host && !view) {
      view = createEditor(host, loaded.text);
      view.dispatch({ selection: { anchor: view.state.doc.length } }); // cursor at end (D-07)
      view.focus();
    }
  });

  $effect(() => () => view?.destroy());
</script>

{#if !loaded}
  <WelcomeScreen
    onProject={(p) => {
      setProjectPath(p.path);
      loaded = p;
    }}
  />
{:else}
  <main class="field">
    <div class="mount" bind:this={host}></div>
  </main>
{/if}

<style>
  :global(body) {
    margin: 0;
    font-family: var(--font-ui);
  }
  .field {
    height: 100vh;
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
