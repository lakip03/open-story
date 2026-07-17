<script lang="ts">
  import { saveStatus, flush } from "../ipc";
</script>

{#if $saveStatus === "error"}
  <aside class="banner" role="alert">
    <p>
      <strong>Couldn't save to disk.</strong> Your latest changes are safe in memory. Check that
      the project folder is writable, then choose <strong>Retry Save</strong>.
    </p>
    <button onclick={() => flush()}>Retry Save</button>
  </aside>
{/if}

<style>
  .banner {
    display: flex;
    align-items: center;
    gap: var(--space-md);
    padding: var(--space-sm) var(--space-md);
    background: var(--color-chrome);
    border-top: 1px solid var(--color-destructive);
    font-size: 13px;
    color: var(--color-ink);
  }
  .banner p {
    margin: 0;
    flex: 1;
  }
  button {
    font-family: inherit;
    font-size: 13px;
    padding: var(--space-xs) var(--space-md);
    border-radius: 4px;
    background: var(--color-destructive);
    color: #fff;
    border: 1px solid var(--color-destructive);
    cursor: pointer;
    white-space: nowrap;
  }
  button:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
