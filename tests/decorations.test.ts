import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, test } from "vitest";
import {
  concealMark,
  fountainDecorations,
  hideForcingMarks,
} from "../src/lib/editor/decorations";
import { baseExtensions } from "../src/lib/editor/setup";
import { advanceElement, currentElement } from "../src/lib/editor/elements";

describe("concealMark — the single leading forcing-mark char to hide (Obsidian-style)", () => {
  test("character cue: @ is the concealed mark", () => {
    expect(concealMark("character", "@SARAH")).toBe("@");
  });
  test("forced scene heading: leading . is concealed", () => {
    expect(concealMark("scene_heading", ".INT. HOUSE")).toBe(".");
  });
  test('".." escape is NOT a heading mark (nothing to conceal)', () => {
    expect(concealMark("scene_heading", "..forced escape")).toBe("");
  });
  test("prefix-inferred heading has no mark", () => {
    expect(concealMark("scene_heading", "INT. HOUSE - DAY")).toBe("");
  });
  test("forced action: leading ! is concealed", () => {
    expect(concealMark("action", "!forced action")).toBe("!");
  });
  test("transition: leading > is concealed", () => {
    expect(concealMark("transition", "> CUT")).toBe(">");
  });
  test("dialogue has no forcing mark", () => {
    expect(concealMark("dialogue", "hello there")).toBe("");
  });
});

// A Decoration.replace over one char has from < to; a Decoration.line is a point at
// line start (from === to). Count the conceal (replace) ranges to assert reveal-on-caret.
function concealCount(state: EditorState): number {
  const set = state.field(fountainDecorations);
  let n = 0;
  const iter = set.iter();
  while (iter.value) {
    if (iter.to > iter.from) n++;
    iter.next();
  }
  return n;
}

describe("build — conceals marks off the caret line, reveals on it (D-02, render-only)", () => {
  const doc = "@SARAH\nHello."; // forced character cue then dialogue

  test("reveal mode, caret elsewhere: the @ mark is concealed", () => {
    const state = EditorState.create({
      doc,
      extensions: [fountainDecorations, hideForcingMarks.of(false)],
      selection: { anchor: doc.length }, // caret on the dialogue line
    });
    expect(concealCount(state)).toBe(1);
  });

  test("reveal mode, caret on the marked line: the @ mark is revealed (no conceal)", () => {
    const state = EditorState.create({
      doc,
      extensions: [fountainDecorations, hideForcingMarks.of(false)],
      selection: { anchor: 0 }, // caret on the @SARAH line
    });
    expect(concealCount(state)).toBe(0);
  });

  test("always-hide ON (default): the @ mark stays concealed even on the caret line", () => {
    const state = EditorState.create({
      doc,
      extensions: [fountainDecorations], // facet defaults to true
      selection: { anchor: 0 }, // caret on the @SARAH line
    });
    expect(concealCount(state)).toBe(1);
  });

  test("atomicRanges provider is registered from the conceal field", () => {
    const state = EditorState.create({ doc, extensions: [fountainDecorations] });
    expect(state.facet(EditorView.atomicRanges).length).toBeGreaterThanOrEqual(1);
  });

  test("canonical buffer is never mutated (D-02)", () => {
    const state = EditorState.create({ doc, extensions: [fountainDecorations] });
    expect(state.doc.toString()).toBe(doc);
  });
});

// Headless EditorView shim (node has no DOM) — same pattern as elements.test.ts:
// routes dispatch through EditorState.update so pendingElement + fountainDecorations update.
function mk(doc: string, cursor = doc.length): EditorView {
  const holder = {
    composing: false,
    state: EditorState.create({ doc, extensions: baseExtensions, selection: { anchor: cursor } }),
    dispatch(spec: Parameters<EditorState["update"]>[0]) {
      holder.state = holder.state.update(spec).state;
    },
  };
  return holder as unknown as EditorView;
}

// The `fountain-<element>` class of the LINE decoration starting at `pos` (from === to),
// or null if none. Line decorations are zero-width points at line start.
function lineClassAt(state: EditorState, pos: number): string | null {
  const iter = state.field(fountainDecorations).iter();
  let cls: string | null = null;
  while (iter.value) {
    if (iter.from === pos && iter.to === iter.from) {
      const c = (iter.value.spec as { class?: string }).class;
      if (c) cls = c;
    }
    iter.next();
  }
  return cls;
}

describe("build — the pending (empty) line is indented to its element (caret-position fix)", () => {
  test("empty line after dialogue renders fountain-dialogue so the caret sits at the dialogue indent", () => {
    const v = mk("\nSARAH\nHello."); // cursor at end of the "Hello." dialogue line
    advanceElement(v); // Enter → new empty line, pending dialogue (the screenshot state)
    expect(currentElement(v.state)).toBe("dialogue");
    const emptyLine = v.state.doc.lineAt(v.state.selection.main.head);
    expect(emptyLine.text).toBe(""); // the line really is empty
    expect(lineClassAt(v.state, emptyLine.from)).toBe("fountain-dialogue");
  });

  test("a plain blank separator with NO pending element stays flush-left (D-03 unchanged)", () => {
    const state = EditorState.create({
      doc: "Action line.\n\nMore action.",
      extensions: baseExtensions,
      selection: { anchor: 0 },
    });
    expect(lineClassAt(state, state.doc.line(2).from)).toBeNull();
  });
});
