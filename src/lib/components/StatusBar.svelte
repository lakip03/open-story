<script lang="ts">
  import { saveStatus, flush } from "../ipc";
  import {
    ELEMENT_NAMES,
    currentElementStore,
    elementMenuOpen,
    openElementMenu,
  } from "../editor/elements";
  import ElementMenu from "./ElementMenu.svelte";
</script>

<footer class="status">
  <button
    class="element"
    aria-label="Change element type"
    onclick={() => openElementMenu()}
  >
    {ELEMENT_NAMES[$currentElementStore]}
  </button>
  {#if $elementMenuOpen}
    <ElementMenu />
  {/if}

  <span class="save">
    {#if $saveStatus === "error"}
      <button class="err" onclick={() => flush()}>Save failed — Retry</button>
    {:else if $saveStatus === "saving"}
      <span>Saving…</span>
    {:else}
      <span>Saved</span>
    {/if}
  </span>
</footer>

<style>
  .status {
    position: relative; /* anchor for the ElementMenu popup */
    height: 28px;
    display: flex;
    align-items: center;
    padding: 0 var(--space-md);
    background: var(--color-chrome);
    border-top: 1px solid var(--color-border);
    font-size: 12px; /* Label */
    color: var(--color-ink-muted);
  }
  .save {
    margin-left: auto; /* save status stays on the right */
  }
  .element {
    font: inherit;
    color: var(--color-ink-muted);
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
  }
  .element:hover {
    color: var(--color-ink);
  }
  .element:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
  .err {
    font: inherit;
    color: var(--color-destructive);
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
  }
  .err:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
