import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { undo } from "@codemirror/commands";
import { describe, expect, test } from "vitest";
import { classifyDoc } from "../src/lib/editor/classify";
import { baseExtensions } from "../src/lib/editor/setup";
import {
  ADVANCE_MAP,
  advanceElement,
  cycleElement,
  currentElement,
  rewriteLineTo,
} from "../src/lib/editor/elements";

// Headless EditorView shim: node has no DOM, so we emulate the two members the
// element commands touch — `state`, `dispatch(spec)`, `composing` — and route
// dispatch through EditorState.update so history() records one event per gesture.
function mk(doc: string, cursor = doc.length, composing = false): EditorView {
  const holder = {
    composing,
    state: EditorState.create({
      doc,
      extensions: baseExtensions,
      selection: { anchor: cursor },
    }),
    dispatch(spec: Parameters<EditorState["update"]>[0]) {
      holder.state = holder.state.update(spec).state;
    },
  };
  return holder as unknown as EditorView;
}

const linesOf = (v: EditorView) => v.state.doc.toString().split("\n");
const classOf = (v: EditorView, lineNo: number) =>
  classifyDoc(linesOf(v))[lineNo - 1].type;

test("ADVANCE_MAP encodes Final Draft element-to-follow defaults (D-01)", () => {
  expect(ADVANCE_MAP).toEqual({
    scene_heading: "action",
    action: "action",
    character: "dialogue",
    parenthetical: "dialogue",
    dialogue: "dialogue",
    transition: "scene_heading",
  });
});

describe("dialogue continuation — Enter continues the block, double-Enter exits", () => {
  test("Enter on a non-empty dialogue line adds ONE newline, pending dialogue", () => {
    const v = mk("\nSARAH\nHello.", 12); // cursor at end of the "Hello." dialogue line
    expect(currentElement(v.state)).toBe("dialogue");
    const before = v.state.doc.length;
    advanceElement(v);
    expect(v.state.doc.length - before).toBe(1); // ONE newline
    expect(currentElement(v.state)).toBe("dialogue"); // keep typing dialogue
  });

  test("second Enter on the empty dialogue line exits to action", () => {
    const v = mk("\nSARAH\nHello.", 12);
    advanceElement(v); // now on an empty pending-dialogue line
    expect(currentElement(v.state)).toBe("dialogue");
    advanceElement(v); // double-Enter -> exit
    expect(currentElement(v.state)).toBe("action");
  });
});

describe("advanceElement (Enter) — grammar-correct newlines + pending element", () => {
  test("after a scene heading: blank line + empty action line (double newline, D-03)", () => {
    const v = mk("INT. HOUSE - DAY");
    expect(currentElement(v.state)).toBe("scene_heading");
    advanceElement(v);
    expect(v.state.doc.toString()).toBe("INT. HOUSE - DAY\n\n");
    // cursor on the new empty line, tracked as a pending action line
    expect(currentElement(v.state)).toBe("action");
  });

  test("after a character cue: single newline, new line pending dialogue", () => {
    const v = mk("\nSARAH\nx", 6); // cursor at end of the SARAH cue
    expect(currentElement(v.state)).toBe("character");
    const before = v.state.doc.length;
    advanceElement(v);
    expect(v.state.doc.length - before).toBe(1); // ONE newline, not two
    expect(currentElement(v.state)).toBe("dialogue");
  });

  test("one gesture = one undo step", () => {
    const v = mk("INT. HOUSE - DAY");
    advanceElement(v);
    undo(v as unknown as Parameters<typeof undo>[0]);
    expect(v.state.doc.toString()).toBe("INT. HOUSE - DAY");
  });

  test("no-op while composing (IME safety)", () => {
    const v = mk("INT. HOUSE - DAY", 16, true);
    expect(advanceElement(v)).toBe(false);
    expect(v.state.doc.toString()).toBe("INT. HOUSE - DAY");
  });
});

describe("cycleElement (Tab) — cycle current line through the six types", () => {
  test("action -> character: uppercases the buffer, no forcing mark (D-02)", () => {
    const v = mk("sarah walks in\nhello there", 3);
    cycleElement(v);
    expect(linesOf(v)[0]).toBe("SARAH WALKS IN"); // uppercased in the buffer
    expect(linesOf(v)[0].startsWith("@")).toBe(false); // inference matches -> no mark
    expect(classOf(v, 1)).toBe("character"); // classifier agrees
  });

  test("one gesture = one undo step", () => {
    const v = mk("sarah walks in\nhello there", 3);
    cycleElement(v);
    undo(v as unknown as Parameters<typeof undo>[0]);
    expect(v.state.doc.toString()).toBe("sarah walks in\nhello there");
  });

  test("no-op while composing", () => {
    const v = mk("sarah walks in\nhello there", 3, true);
    expect(cycleElement(v)).toBe(false);
    expect(v.state.doc.toString()).toBe("sarah walks in\nhello there");
  });
});

describe("rewriteLineTo — forcing marks ONLY when inference wouldn't match (D-02)", () => {
  test("character with lowercase content that must stay lowercase: @ prefix", () => {
    const v = mk("\nmcconaughey\nx");
    rewriteLineTo(v, 2, "character", true); // keepCase -> can't infer -> force
    expect(linesOf(v)[1]).toBe("@mcconaughey");
    expect(classOf(v, 2)).toBe("character");
  });

  test("transition ending in TO: needs no > mark (inference matches)", () => {
    const v = mk("\ncut to:\n");
    rewriteLineTo(v, 2, "transition");
    expect(linesOf(v)[1]).toBe("CUT TO:");
    expect(classOf(v, 2)).toBe("transition");
  });

  test("transition NOT ending in TO: gets the > forcing mark", () => {
    const v = mk("\nsmash cut\n");
    rewriteLineTo(v, 2, "transition");
    expect(linesOf(v)[1].startsWith(">")).toBe(true);
    expect(classOf(v, 2)).toBe("transition");
  });

  test("scene heading with a recognized prefix needs no period", () => {
    const v = mk("\nint. house\n");
    rewriteLineTo(v, 2, "scene_heading");
    expect(linesOf(v)[1]).toBe("INT. HOUSE");
    expect(classOf(v, 2)).toBe("scene_heading");
  });

  test("scene heading without a recognized prefix gets the . forcing mark", () => {
    const v = mk("\nthe kitchen\n");
    rewriteLineTo(v, 2, "scene_heading");
    expect(linesOf(v)[1].startsWith(".")).toBe(true);
    expect(classOf(v, 2)).toBe("scene_heading");
  });

  test("inserts a preceding blank line when a cue needs blank-above to parse", () => {
    const v = mk("some action\nsarah\nhello", 15);
    rewriteLineTo(v, 2, "character"); // prev line non-blank -> engine inserts a blank above
    const ls = linesOf(v);
    expect(ls[0]).toBe("some action");
    expect(ls[1]).toBe(""); // inserted blank line
    expect(ls[2]).toBe("SARAH");
    expect(classifyDoc(ls)[2].type).toBe("character");
  });
});
