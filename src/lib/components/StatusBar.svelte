<script lang="ts">
  import { saveStatus, flush } from "../ipc";
</script>

<footer class="status">
  {#if $saveStatus === "error"}
    <button class="err" onclick={() => flush()}>Save failed — Retry</button>
  {:else if $saveStatus === "saving"}
    <span>Saving…</span>
  {:else}
    <span>Saved</span>
  {/if}
</footer>

<style>
  .status {
    height: 28px;
    display: flex;
    align-items: center;
    padding: 0 var(--space-md);
    background: var(--color-chrome);
    border-top: 1px solid var(--color-border);
    font-size: 12px; /* Label */
    color: var(--color-ink-muted);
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
