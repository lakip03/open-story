<script module lang="ts">
  import { writable } from "svelte/store";
  // Navigator open/close, shared so plan 01-07 only binds Mod+\ to toggleNavigator.
  export const navigatorOpen = writable(true);
  export const toggleNavigator = (): void => navigatorOpen.update((v) => !v);
</script>

<script lang="ts">
  import { EditorView } from "@codemirror/view";
  import { StateEffect } from "@codemirror/state";
  import { buildSceneIndex, classifyDoc, type SceneIndex } from "../editor/classify";

  // The mounted editor (from App, once created). All scene data reads the ONE scene
  // model, buildSceneIndex — RESEARCH forbids a second one.
  let { view }: { view?: EditorView } = $props();

  let index = $state<SceneIndex>({ scenes: [], sections: [] });
  let activeLine = $state(1);
  let wired = false;

  function recompute(state: EditorView["state"]): void {
    const lines = state.doc.toString().split("\n");
    index = buildSceneIndex(classifyDoc(lines), lines);
    activeLine = state.doc.lineAt(state.selection.main.head).number;
  }

  // Register once, when the editor exists: recompute the outline on doc change and
  // re-track the active row on cursor movement (D-15 active-scene tracking).
  $effect(() => {
    if (!view || wired) return;
    wired = true;
    view.dispatch({
      effects: StateEffect.appendConfig.of(
        EditorView.updateListener.of((u) => {
          if (u.docChanged) recompute(u.state);
          else if (u.selectionSet)
            activeLine = u.state.doc.lineAt(u.state.selection.main.head).number;
        }),
      ),
    });
    recompute(view.state);
  });

  // The scene whose heading is the nearest at-or-above the cursor line.
  const activeSceneLine = $derived(
    index.scenes.reduce((best, s) => (s.line <= activeLine && s.line > best ? s.line : best), 0),
  );

  // Sections + scenes interleaved in document order; section labels only appear
  // when the writer actually uses Fountain # sections (D-15).
  type Row =
    | { kind: "section"; line: number; label: string }
    | { kind: "scene"; line: number; n: number; slug: string };
  const rows = $derived<Row[]>(
    [
      ...index.sections.map((s) => ({ kind: "section" as const, line: s.line, label: s.label })),
      ...index.scenes.map((s) => ({ kind: "scene" as const, line: s.line, n: s.n, slug: s.slug })),
    ].sort((a, b) => a.line - b.line),
  );

  function jump(line: number): void {
    if (!view) return;
    const from = view.state.doc.line(line).from;
    view.dispatch({
      selection: { anchor: from },
      effects: EditorView.scrollIntoView(from, { y: "center" }),
    });
    view.focus();
  }
</script>

<nav class="nav" aria-label="Scene navigator">
  {#if index.scenes.length === 0}
    <p class="empty">No scenes yet. Type INT. or EXT. to start your first scene.</p>
  {:else}
    <ul class="rows">
      {#each rows as row (row.kind + row.line)}
        {#if row.kind === "section"}
          <li class="group">{row.label.toUpperCase()}</li>
        {:else}
          <li>
            <button
              class="scene"
              class:active={row.line === activeSceneLine}
              onclick={() => jump(row.line)}
            >
              {row.n} · {row.slug}
            </button>
          </li>
        {/if}
      {/each}
    </ul>
  {/if}
</nav>

<style>
  .nav {
    height: 100%;
    overflow-y: auto;
    background: var(--color-chrome);
    padding: var(--space-sm) 0;
    box-sizing: border-box;
  }
  .empty {
    margin: 0;
    padding: var(--space-md);
    font-size: 13px;
    line-height: 1.5;
    color: var(--color-ink-muted);
  }
  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .group {
    padding: var(--space-md) var(--space-md) var(--space-xs);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--color-ink-muted);
  }
  .scene {
    display: block;
    width: 100%;
    min-height: 36px;
    padding: var(--space-sm) var(--space-md);
    border: none;
    background: none;
    text-align: left;
    font-family: var(--font-ui);
    font-size: 13px;
    line-height: 1.5;
    color: var(--color-ink);
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .scene:hover {
    background: rgba(0, 0, 0, 0.04);
  }
  .scene.active {
    /* accent-reserved #2 — active scene row (UI-SPEC) */
    background: color-mix(in oklab, var(--color-accent) 10%, transparent);
    font-weight: 600;
  }
</style>
