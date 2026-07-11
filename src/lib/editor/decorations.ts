import { StateField, type Extension } from "@codemirror/state";
import type { Text } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";
import { classifyDoc } from "./classify";

// EDIT-03: render the canonical Fountain buffer as an industry-formatted page using
// per-line CSS classes. Decorations add classes only — they NEVER edit the buffer,
// so the plain text on disk stays byte-for-byte what the writer sees.

function build(doc: Text): DecorationSet {
  const lines: string[] = [];
  for (let i = 1; i <= doc.lines; i++) lines.push(doc.line(i).text);
  const decos = [];
  for (const { line, type } of classifyDoc(lines)) {
    // Blank lines get no decoration (D-03: visible, never collapsed).
    if (type === "blank") continue;
    decos.push(Decoration.line({ class: `fountain-${type}` }).range(doc.line(line).from));
  }
  return Decoration.set(decos);
}

/** StateField that reclassifies the whole doc on change and paints line classes.
 *  ponytail: full-doc rebuild per change — regex/line is low-ms at feature length;
 *  upgrade path is a viewport-only ViewPlugin if profiling shows lag (RESEARCH A7). */
export const fountainDecorations: Extension = StateField.define<DecorationSet>({
  create: (state) => build(state.doc),
  update: (deco, tr) => (tr.docChanged ? build(tr.state.doc) : deco),
  provide: (f) => EditorView.decorations.from(f),
});
