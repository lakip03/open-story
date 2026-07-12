import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { fountainDecorations } from "./decorations";
import { elementKeys, pendingElement, elementStatus } from "./elements";
import { smartTypeExt } from "./smarttype";
import "./screenplay.css";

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
  // Tab/Enter element engine (EDIT-01, KEY-01): Prec.highest keymap + pending-element
  // state + the status-bar element tracker. One element-truth source (classifyDoc).
  elementKeys,
  pendingElement,
  elementStatus,
  // SmartType context-aware autocomplete (EDIT-02) — reads the same classifier.
  smartTypeExt,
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
