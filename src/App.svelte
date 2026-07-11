<script lang="ts">
  import { onMount } from "svelte";
  import type { EditorView } from "@codemirror/view";
  import { createEditor } from "./lib/editor/setup";

  let host: HTMLDivElement;

  // Placeholder doc until project open/create lands (plan 01-04+).
  const placeholder = `INT. LIGHTHOUSE - NIGHT

The lamp turns. Rain lashes the glass.

THOMAS
Start writing. Everything saves to your disk as plain text you own.
`;

  onMount(() => {
    const view: EditorView = createEditor(host, placeholder);
    return () => view.destroy();
  });
</script>

<main class="field">
  <div class="mount" bind:this={host}></div>
</main>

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
