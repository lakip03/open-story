import { Compartment, Facet, StateField, type EditorState } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";
import { classifyDoc, type FountainElement } from "./classify";
import { pendingElement } from "./elements";

// Preference facet: true = conceal the forcing mark on EVERY line incl. the caret line
// (always-hide, the caret-bug fix); false = reveal-on-caret (the prior 01-08 behavior).
// Combined value is the last provider's boolean, defaulting to true when nothing provides.
export const hideForcingMarks = Facet.define<boolean, boolean>({
  combine: (values) => (values.length ? values[values.length - 1] : true),
});

// Reconfigured at runtime from the settings store by plan 01-12.
export const hideMarksCompartment = new Compartment();

// EDIT-03: render the canonical Fountain buffer as an industry-formatted page using
// per-line CSS classes. Decorations add classes only — they NEVER edit the buffer,
// so the plain text on disk stays byte-for-byte what the writer sees.

// The one leading char the element engine forces per type (elements.ts MARK). The
// render conceals it Obsidian-style so the page reads clean while the buffer keeps
// its marks (D-02).
const CONCEAL: Partial<Record<FountainElement, string>> = {
  scene_heading: ".",
  character: "@",
  transition: ">",
  action: "!",
};

/** The single leading forcing-mark char to hide for `type`, or "" when there is
 *  nothing to conceal. The ".." escape is not a heading mark, so it stays visible.
 *  ponytail: conceals exactly one leading col-0 mark — what the engine writes and
 *  what authors type; leading-whitespace-then-mark is left visible. */
export function concealMark(type: FountainElement, text: string): string {
  const mark = CONCEAL[type];
  if (!mark || text[0] !== mark) return "";
  if (type === "scene_heading" && text[1] === ".") return ""; // ".." escape
  return mark;
}

function build(state: EditorState): DecorationSet {
  const doc = state.doc;
  const lines: string[] = [];
  for (let i = 1; i <= doc.lines; i++) lines.push(doc.line(i).text);
  const cursorLine = doc.lineAt(state.selection.main.head).number;
  const hideAll = state.facet(hideForcingMarks);
  // The element a freshly-advanced empty line is waiting to become (elements.ts). An empty
  // line has no classifier content, so without this its caret sits at the action margin
  // while typed text lands at the element's indent — the "caret not where it writes" bug.
  // Give that one line its pending element's indent class (Final Draft parity, same truth
  // source the status bar / Tab-Enter engine already use via currentElement).
  const pending = state.field(pendingElement, false) ?? null;
  const pendLine = pending ? doc.lineAt(pending.pos).number : -1;
  const decos = [];
  for (const { line, type } of classifyDoc(lines)) {
    if (type === "blank") {
      // D-03: blanks stay visible/uncollapsed. Only the pending line gets an indent class
      // (no conceal — no content yet); every other blank stays flush-left.
      if (pending && line === pendLine)
        decos.push(Decoration.line({ class: `fountain-${pending.element}` }).range(doc.line(line).from));
      continue;
    }
    const l = doc.line(line);
    decos.push(Decoration.line({ class: `fountain-${type}` }).range(l.from));
    // hideAll: conceal on every line (incl. caret). Otherwise conceal everywhere except
    // the caret line, where the mark stays editable. Render-only: buffer untouched (D-02).
    if ((hideAll || line !== cursorLine) && concealMark(type, l.text)) {
      decos.push(Decoration.replace({}).range(l.from, l.from + 1));
    }
  }
  return Decoration.set(decos, true); // sort: line + replace share a start offset
}

/** StateField that reclassifies the whole doc on change and paints line classes,
 *  concealing forcing marks off the caret line and revealing them on it.
 *  ponytail: full-doc rebuild per change/caret move — regex/line is low-ms at feature
 *  length; upgrade path is a viewport-only ViewPlugin if profiling shows lag (RESEARCH A7). */
export const fountainDecorations = StateField.define<DecorationSet>({
  create: (state) => build(state),
  update: (deco, tr) => {
    const hideAll = tr.state.facet(hideForcingMarks);
    const facetChanged = tr.startState.facet(hideForcingMarks) !== hideAll;
    // With always-hide the conceal no longer depends on the caret line — DO NOT rebuild on
    // selection (removes the per-caret-move reflow that dropped the caret off-by-one). Still
    // rebuild on doc change, on the facet flip, and (reveal mode only) on selection.
    return tr.docChanged || facetChanged || (!hideAll && tr.selection) ? build(tr.state) : deco;
  },
  // atomicRanges from the same field makes the caret skip each concealed mark as one unit
  // (fixes Left/Right/Home landing inside the hidden glyph). Zero-width line decorations are
  // inert as atomic ranges. This was the missing piece — previously zero providers.
  provide: (f) => [
    EditorView.decorations.from(f),
    EditorView.atomicRanges.of((view) => view.state.field(f)),
  ],
});
