import { StateField, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";
import { classifyDoc, type FountainElement } from "./classify";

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
  const decos = [];
  for (const { line, type } of classifyDoc(lines)) {
    // Blank lines get no decoration (D-03: visible, never collapsed).
    if (type === "blank") continue;
    const l = doc.line(line);
    decos.push(Decoration.line({ class: `fountain-${type}` }).range(l.from));
    // Conceal the forcing mark everywhere except the caret line, where it must stay
    // editable. Render-only: the buffer is untouched (D-02).
    if (line !== cursorLine && concealMark(type, l.text)) {
      decos.push(Decoration.replace({}).range(l.from, l.from + 1));
    }
  }
  return Decoration.set(decos, true); // sort: line + replace share a start offset
}

/** StateField that reclassifies the whole doc on change and paints line classes,
 *  concealing forcing marks off the caret line and revealing them on it.
 *  ponytail: full-doc rebuild per change/caret move — regex/line is low-ms at feature
 *  length; upgrade path is a viewport-only ViewPlugin if profiling shows lag (RESEARCH A7). */
export const fountainDecorations: Extension = StateField.define<DecorationSet>({
  create: (state) => build(state),
  update: (deco, tr) => (tr.docChanged || tr.selection ? build(tr.state) : deco),
  provide: (f) => EditorView.decorations.from(f),
});
