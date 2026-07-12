<script lang="ts">
  // Inline element menu (D-04) — same visual language as the SmartType popup: panel
  // background, 13px body, xs item padding, selected item in accent. Lists the six
  // writer-facing types in Tab order; applying rewrites the cursor line via the one
  // write path (rewriteLineTo) and returns focus to the editor.
  import { CYCLE_ORDER } from "../editor/classify";
  import {
    ELEMENT_NAMES,
    currentElementStore,
    elementMenuOpen,
    getActiveView,
    rewriteLineTo,
  } from "../editor/elements";

  let list = $state<HTMLUListElement>();
  // Highlight starts on the current line's element.
  let active = $state(Math.max(0, CYCLE_ORDER.indexOf($currentElementStore)));

  $effect(() => {
    active = Math.max(0, CYCLE_ORDER.indexOf($currentElementStore));
    list?.focus();
  });

  function close() {
    elementMenuOpen.set(false);
    getActiveView()?.focus();
  }

  function apply(i: number) {
    const view = getActiveView();
    if (view) {
      const lineNo = view.state.doc.lineAt(view.state.selection.main.head).number;
      rewriteLineTo(view, lineNo, CYCLE_ORDER[i]);
    }
    close();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      active = (active + 1) % CYCLE_ORDER.length;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      active = (active - 1 + CYCLE_ORDER.length) % CYCLE_ORDER.length;
    } else if (e.key === "Enter") {
      e.preventDefault();
      apply(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<ul
  class="menu"
  role="listbox"
  aria-label="Element type"
  tabindex="0"
  bind:this={list}
  {onkeydown}
>
  {#each CYCLE_ORDER as type, i (type)}
    <li
      role="option"
      aria-selected={i === active}
      class:selected={i === active}
      onclick={() => apply(i)}
      onmouseenter={() => (active = i)}
    >
      {ELEMENT_NAMES[type]}
    </li>
  {/each}
</ul>

<style>
  .menu {
    position: absolute;
    bottom: calc(100% + var(--space-xs));
    left: var(--space-md);
    z-index: 10;
    margin: 0;
    padding: var(--space-xs);
    list-style: none;
    min-width: 160px;
    background: var(--color-paper);
    border: 1px solid var(--color-border);
    border-radius: 4px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
    font-size: 13px; /* SmartType popup body */
    color: var(--color-ink);
    outline: none;
    animation: pop 120ms ease-out; /* ≤150ms entry (UI-SPEC Motion) */
  }
  .menu li {
    padding: var(--space-xs) var(--space-sm);
    border-radius: 3px;
    cursor: pointer;
  }
  .menu li.selected {
    background: var(--color-accent);
    color: #fff;
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .menu {
      animation: none;
    }
  }
</style>
