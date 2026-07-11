<script lang="ts">
  import { documentDir } from "@tauri-apps/api/path";
  import { createProject, openProject, pickFolder, type ProjectLoad } from "../ipc";

  let { onProject }: { onProject: (p: ProjectLoad) => void } = $props();

  const LAST_LOCATION = "openstory:lastLocation";

  let creating = $state(false);
  let name = $state("");
  let location = $state("");
  let backups = $state(true); // D-12: default ON
  let error = $state("");
  let busy = $state(false);

  async function beginCreate() {
    creating = true;
    error = "";
    if (!location) {
      location = localStorage.getItem(LAST_LOCATION) ?? (await documentDir().catch(() => ""));
    }
  }

  async function choose() {
    const picked = await pickFolder(location || undefined);
    if (picked) location = picked;
  }

  async function confirmCreate() {
    if (busy) return;
    error = "";
    busy = true;
    try {
      const p = await createProject(name.trim(), location, backups);
      localStorage.setItem(LAST_LOCATION, location);
      onProject(p);
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }

  async function openFolder() {
    if (busy) return;
    error = "";
    const picked = await pickFolder(localStorage.getItem(LAST_LOCATION) ?? undefined);
    if (!picked) return;
    busy = true;
    try {
      const p = await openProject(picked);
      onProject(p);
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
</script>

<main class="welcome">
  <section>
    <h1>Start your screenplay</h1>
    <p class="body">
      Create a project or open an existing folder. Everything is saved to your disk as plain
      text you own.
    </p>

    {#if !creating}
      <div class="actions">
        <button class="primary" onclick={beginCreate}>Create Project</button>
        <button class="ghost" onclick={openFolder} disabled={busy}>Open Folder…</button>
      </div>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
    {:else}
      <form class="dialog" onsubmit={(e) => { e.preventDefault(); confirmCreate(); }}>
        <label class="field">
          <span>Project name</span>
          <!-- svelte-ignore a11y_autofocus -->
          <input bind:value={name} autofocus autocomplete="off" spellcheck="false" />
        </label>
        {#if error}<p class="error" role="alert">{error}</p>{/if}

        <div class="field">
          <span>Location</span>
          <div class="loc-row">
            <span class="path" title={location}>{location || "Choose a folder…"}</span>
            <button type="button" class="ghost" onclick={choose}>Choose…</button>
          </div>
        </div>

        <label class="checkbox">
          <input type="checkbox" bind:checked={backups} />
          <span>Keep rolling backups (.bak folder)</span>
        </label>

        <div class="actions">
          <button
            type="submit"
            class="primary"
            disabled={busy || !name.trim() || !location}
          >
            Create Project
          </button>
          <button type="button" class="ghost" onclick={() => (creating = false)}>Cancel</button>
        </div>
      </form>
    {/if}
  </section>
</main>

<style>
  .welcome {
    height: 100vh;
    display: grid;
    place-items: center;
    background: var(--color-chrome);
    font-family: var(--font-ui);
    color: var(--color-ink);
  }
  section {
    width: 420px;
    display: flex;
    flex-direction: column;
    gap: var(--space-lg);
  }
  h1 {
    font-size: 20px;
    font-weight: 600;
    line-height: 1.2;
    margin: 0;
  }
  .body {
    font-size: 13px;
    line-height: 1.5;
    color: var(--color-ink-muted);
    margin: 0;
  }
  .actions {
    display: flex;
    gap: var(--space-sm);
  }
  button {
    font-family: inherit;
    font-size: 13px;
    padding: var(--space-sm) var(--space-md);
    border-radius: 4px;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  /* The one accent-filled element on this surface (UI-SPEC accent-reserved #1). */
  .primary {
    background: var(--color-accent);
    color: #fff;
    border: 1px solid var(--color-accent);
  }
  .ghost {
    background: transparent;
    color: var(--color-ink);
    border: 1px solid var(--color-border);
  }
  :global(button):focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
  .dialog {
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
    font-size: 12px;
    color: var(--color-ink-muted);
  }
  .field input:not([type]) {
    font-family: inherit;
    font-size: 13px;
    color: var(--color-ink);
    padding: var(--space-sm);
    border: 1px solid var(--color-border);
    border-radius: 4px;
    background: var(--color-paper);
  }
  input:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 1px;
  }
  .loc-row {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
  }
  .path {
    flex: 1;
    font-size: 13px;
    color: var(--color-ink);
    padding: var(--space-sm);
    border: 1px solid var(--color-border);
    border-radius: 4px;
    background: var(--color-paper);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .checkbox {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    font-size: 13px;
    color: var(--color-ink);
  }
  .error {
    font-size: 12px;
    color: var(--color-destructive);
    margin: 0;
  }
</style>
