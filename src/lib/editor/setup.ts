import { EditorState, RangeSetBuilder, type Extension } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { search, getSearchQuery } from "@codemirror/search";
import { fountainDecorations, hideForcingMarks, hideMarksCompartment } from "./decorations";
import { elementKeys, pendingElement, elementStatus } from "./elements";
import { smartTypeExt } from "./smarttype";
import "./screenplay.css";

// Current-match highlight for the custom FindReplacePanel (UI-SPEC accent-reserved #4).
// @codemirror/search's own highlighter only paints while its BUILT-IN panel is open
// (index.js: `if (!panel …) return`), and we ship our own panel — so this reproduces its
// mark/selected-mark logic, ungated. Bespoke classes (not .cm-searchMatch) avoid a
// specificity fight with search()'s baseTheme yellow. Cleared when the panel sets an
// empty query on close. ponytail: full-doc scan per relevant update — fine for a
// screenplay-sized buffer; cap to the viewport if a very long script ever drags.
const allMark = Decoration.mark({ class: "os-search-match" });
const currentMark = Decoration.mark({ class: "os-search-match os-search-match-current" });

const searchHighlight = ViewPlugin.fromClass(
  class {
    decos: DecorationSet;
    constructor(view: EditorView) {
      this.decos = this.build(view);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.transactions.some((t) => t.effects.length))
        this.decos = this.build(u.view);
    }
    build(view: EditorView): DecorationSet {
      const q = getSearchQuery(view.state);
      if (!q.valid) return Decoration.none;
      const sel = view.state.selection.main;
      const b = new RangeSetBuilder<Decoration>();
      for (const { from, to } of q.getCursor(view.state))
        b.add(from, to, from === sel.from && to === sel.to ? currentMark : allMark);
      return b.finish();
    }
  },
  { decorations: (v) => v.decos },
);

// The white 8.5in page column in Courier Prime. Per-element indents (character,
// dialogue, transition…) arrive in plan 01-03 as line decorations over the buffer.
// ponytail: single light theme, no decorations yet — this is the walking skeleton.
const pageTheme = EditorView.theme({
  "&": {
    width: "816px" /* 8.5in @ 96dpi */,
    minHeight: "11in",
    background: "var(--color-paper)",
    color: "var(--color-ink)",
    boxShadow: "0 1px 4px rgba(0, 0, 0, 0.12)",
    borderRadius: "2px",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { overflow: "visible" },
  ".cm-content": {
    fontFamily: 'var(--font-script, "Courier Prime", monospace)',
    fontSize: "16px" /* 12pt @ 96dpi */,
    lineHeight: "1.0",
    caretColor: "var(--color-ink)",
    padding: "1in 1in 1in 1.5in" /* left 1.5in, right 1in (UI-SPEC page contract) */,
  },
});

/** The shipped extension set. Exported so tests assert against the REAL config
 *  (EDIT-10 undo depth), not a copy. */
export const baseExtensions: Extension[] = [
  // minDepth raised to satisfy EDIT-10 (unlimited undo) — default is 100 and prunes.
  history({ minDepth: 1_000_000 }),
  keymap.of([...defaultKeymap, ...historyKeymap]),
  EditorView.lineWrapping,
  // Render the canonical Fountain buffer as an industry-formatted page (EDIT-03).
  fountainDecorations,
  // Always-hide default; placeholder value the settings store reconfigures at runtime (01-12).
  hideMarksCompartment.of(hideForcingMarks.of(true)),
  // Tab/Enter element engine (EDIT-01, KEY-01): Prec.highest keymap + pending-element
  // state + the status-bar element tracker. One element-truth source (classifyDoc).
  elementKeys,
  pendingElement,
  elementStatus,
  // SmartType context-aware autocomplete (EDIT-02) — reads the same classifier.
  smartTypeExt,
  // Find/replace (EDIT-09, D-16): search() holds the query state so setSearchQuery +
  // findNext/replaceAll work; searchHighlight paints matches for our custom panel. No
  // searchKeymap — Mod-f/Mod-Alt-f/Ctrl-h are wired app-level, not to CM's built-in panel.
  search(),
  searchHighlight,
  // CM6 does not enable native spellcheck by itself (RESEARCH Pattern 6, frontend half).
  // ponytail: SPELL-01 verified on macOS — WKWebView gives context-menu suggestions but
  // draws NO red underline (accepted for Phase 1). Upgrade path: Rust `spellbook` if drift bites.
  EditorView.contentAttributes.of({
    spellcheck: "true",
    autocorrect: "off",
    autocapitalize: "off",
  }),
  pageTheme,
];

/** Mount a CodeMirror 6 editor for the screenplay buffer. Create ONCE (onMount);
 *  never rebuild reactively or undo history is wiped (RESEARCH anti-pattern). */
export function createEditor(parent: HTMLElement, doc: string): EditorView {
  return new EditorView({
    parent,
    state: EditorState.create({ doc, extensions: baseExtensions }),
  });
}
