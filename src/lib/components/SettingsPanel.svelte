<script lang="ts">
  // The app's first settings surface. Gear button toggles a small popover with the
  // preference checkboxes. Adding a preference = one more <label> row bound to a new
  // $settings.* key — no structural change (matches settings.ts's DEFAULTS pattern).
  import { settings } from "../settings";

  let open = $state(false);

  // ponytail: gear-click toggle + Escape is enough dismissal; outside-click is a later
  // polish (one listener, not worth it for a single-checkbox panel yet).
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      open = false;
    }
  }
</script>

<div class="settings">
  <button
    class="gear"
    aria-label="Settings"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    ⚙
  </button>
  {#if open}
    <div class="panel" role="group" aria-label="Settings" {onkeydown}>
      <label class="row">
        <input type="checkbox" bind:checked={$settings.hideForcingMarks} />
        Hide forcing marks
      </label>
      <p class="hint">Hides the @ . ! &gt; characters that force an element.</p>
    </div>
  {/if}
</div>

<style>
  .settings {
    position: relative; /* anchor for the popover */
    display: flex;
    align-items: center;
    padding: 0 var(--space-md);
  }
  .gear {
    font: inherit;
    font-size: 14px;
    line-height: 1;
    color: var(--color-ink-muted);
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
  }
  .gear:hover {
    color: var(--color-ink);
  }
  .gear:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
  .panel {
    position: absolute;
    bottom: calc(100% + var(--space-xs));
    right: var(--space-xs);
    z-index: 10;
    min-width: 220px;
    padding: var(--space-sm);
    background: var(--color-paper);
    border: 1px solid var(--color-border);
    border-radius: 4px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
    color: var(--color-ink);
    animation: pop 120ms ease-out; /* ≤150ms entry (UI-SPEC Motion) */
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    font-size: 13px;
    cursor: pointer;
  }
  .hint {
    margin: var(--space-xs) 0 0;
    font-size: 12px;
    line-height: 1.4;
    color: var(--color-ink-muted);
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .panel {
      animation: none;
    }
  }
</style>
