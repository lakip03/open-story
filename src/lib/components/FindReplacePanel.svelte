<script lang="ts">
  // The ONLY bespoke find/replace piece (Don't Hand-Roll): the search LOGIC is
  // @codemirror/search's — findNext/findPrevious/replaceNext/replaceAll driven by a
  // literal SearchQuery pushed with setSearchQuery. This component is just the UI-SPEC
  // chrome panel around it (D-16 scope: plain text + match-case, count, next/prev,
  // replace one/all — literal only, no regex or word-boundary toggles).
  import type { EditorView } from "@codemirror/view";
  import {
    SearchQuery,
    setSearchQuery,
    findNext,
    findPrevious,
    replaceNext,
    replaceAll,
  } from "@codemirror/search";
  import { literalQuery, matchRanges } from "../editor/search";

  let {
    view,
    mode,
    onClose,
  }: { view: EditorView; mode: "find" | "replace"; onClose: () => void } = $props();

  let search = $state("");
  let replace = $state("");
  // Panel owns its expand state so Cmd/Ctrl+F (mode="find") can reveal replace; the
  // effect keeps Cmd+Alt+F / Ctrl+H (mode="replace") opening straight into replace.
  let showReplace = $state(mode === "replace");
  $effect(() => {
    if (mode === "replace") showReplace = true;
  });
  let caseSensitive = $state(false);
  let total = $state(0);
  let current = $state(0); // 1-based index of the current match; 0 = none focused
  let findInput = $state<HTMLInputElement>();

  // Push the literal query into CM whenever it changes; recompute the count. The query
  // carries `replace` so replaceNext/replaceAll know the replacement. Clearing on unmount
  // wipes the highlight (setup.ts's searchHighlight gates on a valid query).
  $effect(() => {
    view.dispatch({ effects: setSearchQuery.of(literalQuery(search, caseSensitive, replace)) });
    refresh();
    return () => view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: "" })) });
  });

  function refresh(): void {
    const ranges = matchRanges(literalQuery(search, caseSensitive, replace), view.state);
    total = ranges.length;
    const sel = view.state.selection.main;
    const i = ranges.findIndex((r) => r.from === sel.from && r.to === sel.to);
    current = i >= 0 ? i + 1 : 0;
  }

  // Commands act on the view via dispatch (no focus needed); keep focus in the panel.
  const next = () => (findNext(view), refresh());
  const prev = () => (findPrevious(view), refresh());
  const replaceOne = () => (replaceNext(view), refresh());
  const replaceEvery = () => (replaceAll(view), refresh()); // one transaction → one undo

  function onFindKey(e: KeyboardEvent): void {
    if (e.key === "Enter") {
      e.preventDefault();
      e.shiftKey ? prev() : next();
    }
  }

  $effect(() => {
    if (mode) findInput?.focus();
  });
</script>

<div class="find" role="search">
  <div class="row">
    <button
      class="ico"
      onclick={() => (showReplace = !showReplace)}
      aria-label="Toggle replace"
      aria-expanded={showReplace}
      title="Replace"
    >{showReplace ? "⌄" : "›"}</button>
    <input
      bind:this={findInput}
      bind:value={search}
      onkeydown={onFindKey}
      class="q"
      placeholder="Find"
      aria-label="Find"
      autocomplete="off"
      spellcheck="false"
    />
    <span class="count" aria-live="polite">{total ? `${current} of ${total}` : "0 of 0"}</span>
    <button class="ico" onclick={prev} disabled={!total} aria-label="Previous match" title="Previous (Shift+Enter)">‹</button>
    <button class="ico" onclick={next} disabled={!total} aria-label="Next match" title="Next (Enter)">›</button>
    <label class="case" title="Match case">
      <input type="checkbox" bind:checked={caseSensitive} aria-label="Match case" />
      <span>Aa</span>
    </label>
    <button class="ico close" onclick={onClose} aria-label="Close find" title="Close (Esc)">✕</button>
  </div>

  {#if showReplace}
    <div class="row">
      <input
        bind:value={replace}
        class="q"
        placeholder="Replace"
        aria-label="Replace with"
        autocomplete="off"
        spellcheck="false"
      />
      <button class="txt" onclick={replaceOne} disabled={!total}>Replace</button>
      <button class="txt" onclick={replaceEvery} disabled={!total}>Replace All</button>
    </div>
  {/if}
</div>

<style>
  /* UI-SPEC find/replace panel: chrome surface, 1px border, md padding, 13px body. */
  .find {
    background: var(--color-chrome);
    border-bottom: 1px solid var(--color-border);
    padding: var(--space-sm) var(--space-md);
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    font-family: var(--font-ui);
    font-size: 13px;
    color: var(--color-ink);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
  }
  .q {
    flex: 1;
    font: inherit;
    color: var(--color-ink);
    padding: var(--space-xs) var(--space-sm);
    border: 1px solid var(--color-border);
    border-radius: 4px;
    background: var(--color-paper);
  }
  .count {
    min-width: 5em;
    text-align: right;
    color: var(--color-ink-muted);
    font-variant-numeric: tabular-nums;
  }
  .ico,
  .txt {
    font: inherit;
    cursor: pointer;
    border: 1px solid var(--color-border);
    background: var(--color-paper);
    border-radius: 4px;
    color: var(--color-ink);
  }
  .ico {
    width: 24px;
    height: 24px;
    padding: 0;
    line-height: 1;
  }
  .txt {
    padding: var(--space-xs) var(--space-sm);
  }
  .ico:disabled,
  .txt:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .case {
    display: flex;
    align-items: center;
    gap: 2px;
    color: var(--color-ink-muted);
    cursor: pointer;
    user-select: none;
  }
  :global(.find button):focus-visible,
  :global(.find input):focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 1px;
  }
</style>
