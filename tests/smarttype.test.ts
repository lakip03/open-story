import { EditorState } from "@codemirror/state";
import { CompletionContext } from "@codemirror/autocomplete";
import { describe, expect, test } from "vitest";
import { baseExtensions } from "../src/lib/editor/setup";
import {
  contextAt,
  optionsFor,
  smartType,
  DEFAULT_TIMES,
  DEFAULT_TRANSITIONS,
} from "../src/lib/editor/smarttype";

// Headless EditorState with the real shipped config (baseExtensions carries the
// pendingElement field contextAt reads). Cursor defaults to doc end.
function mk(doc: string, cursor = doc.length): EditorState {
  return EditorState.create({
    doc,
    extensions: baseExtensions,
    selection: { anchor: cursor },
  });
}

const labels = (doc: string, kind: Parameters<typeof optionsFor>[0]) =>
  optionsFor(kind, mk(doc)).map((o) => o.label);

describe("contextAt — the four D-13 contexts", () => {
  test("'location' on a scene-heading line before the ' - ' separator", () => {
    const doc = "INT. LIGHTHOUSE - DAY";
    // cursor right after "INT. LIG"
    const s = mk(doc, "INT. LIG".length);
    expect(contextAt(s, s.selection.main.head)).toBe("location");
  });

  test("'time' when the cursor sits after the ' - ' separator", () => {
    const doc = "INT. LIGHTHOUSE - DA";
    const s = mk(doc, doc.length);
    expect(contextAt(s, s.selection.main.head)).toBe("time");
  });

  test("'character' on a classified character cue line", () => {
    // blank above + non-blank below → classifier resolves line 3 as a cue
    const doc = "INT. HOUSE - DAY\n\nSAR\nHello.";
    const pos = doc.indexOf("SAR") + 3; // after "SAR"
    const s = mk(doc, pos);
    expect(contextAt(s, s.selection.main.head)).toBe("character");
  });

  test("'transition' on a forced transition line", () => {
    const doc = "> CU";
    const s = mk(doc, doc.length);
    expect(contextAt(s, s.selection.main.head)).toBe("transition");
  });

  test("null on ordinary action / dialogue", () => {
    const doc = "Just some action text.";
    const s = mk(doc, doc.length);
    expect(contextAt(s, s.selection.main.head)).toBeNull();
  });
});

describe("optionsFor — doc-derived + defaults (D-14)", () => {
  test("character options are exactly the cue names, extensions & caret stripped, deduped", () => {
    const doc = [
      "INT. HOUSE - DAY",
      "",
      "SARAH (V.O.)",
      "Hello there.",
      "",
      "MARCUS^",
      "Hi.",
      "",
      "SARAH",
      "Again.",
      "",
    ].join("\n");
    // selection on the trailing blank so no partial current-line cue leaks in
    expect(labels(doc, "character")).toEqual(["SARAH", "MARCUS"]);
  });

  test("location options include every distinct slugline location", () => {
    const doc = "INT. LIGHTHOUSE - DAY\n\nAction.\n\nEXT. DOCK - NIGHT\n\n";
    const opts = labels(doc, "location");
    expect(opts).toContain("LIGHTHOUSE");
    expect(opts).toContain("DOCK");
  });

  test("blank doc still offers the standard times and transitions (D-14)", () => {
    expect(labels("", "time")).toEqual(DEFAULT_TIMES);
    expect(labels("", "transition")).toEqual(DEFAULT_TRANSITIONS);
  });

  test("doc-derived entries rank before industry defaults", () => {
    const doc = "INT. HOUSE - MORNING\n\n"; // selection on the trailing blank
    const opts = optionsFor("time", mk(doc));
    expect(opts[0].label).toBe("MORNING");
    expect(opts.map((o) => o.label)).toContain("DAY");
    const morning = opts.find((o) => o.label === "MORNING")!;
    const day = opts.find((o) => o.label === "DAY")!;
    expect(morning.boost ?? 0).toBeGreaterThan(day.boost ?? 0);
  });
});

describe("contextAt — character-cue-in-progress (Gap 2)", () => {
  // Natural top-down flow: the writer starts a new cue line (blank above, still
  // blank below) so the classifier calls it action — contextAt must still see a cue.
  const doc = "INT. HOUSE - DAY\n\nSARAH\nHi.\n\nSAR";

  test("'character' for an in-progress cue the classifier can't see yet", () => {
    const s = mk(doc, doc.length); // cursor after the trailing "SAR"
    expect(contextAt(s, s.selection.main.head)).toBe("character");
  });

  test("smartType surfaces a matching prior name for the in-progress cue", () => {
    const s = mk(doc, doc.length);
    const r = smartType(new CompletionContext(s, s.selection.main.head, false));
    expect(r).not.toBeNull();
    expect(r!.options.map((o) => o.label)).toContain("SARAH");
  });

  test("no popup on a fresh script with no prior cue (doc-derived only)", () => {
    const s = mk("SAR", 3);
    const r = smartType(new CompletionContext(s, s.selection.main.head, false));
    expect(r).toBeNull();
  });
});

describe("smartType source — popup only while matches exist (D-13)", () => {
  test("returns a result with options for a matching prefix", () => {
    const doc = "INT. LIGHTHOUSE - DAY\n\nAction.\n\nEXT. LIG";
    const s = mk(doc, doc.length);
    const r = smartType(new CompletionContext(s, s.selection.main.head, false));
    expect(r).not.toBeNull();
    expect(r!.options.map((o) => o.label)).toContain("LIGHTHOUSE");
  });

  test("returns null when the typed prefix matches nothing", () => {
    const doc = "INT. LIGHTHOUSE - DAY\n\nAction.\n\nEXT. ZZQ";
    const s = mk(doc, doc.length);
    const r = smartType(new CompletionContext(s, s.selection.main.head, false));
    expect(r).toBeNull();
  });

  test("returns null with an empty (untyped) non-explicit segment", () => {
    const doc = "INT. LIGHTHOUSE - DAY\n\nAction.\n\nEXT. ";
    const s = mk(doc, doc.length);
    const r = smartType(new CompletionContext(s, s.selection.main.head, false));
    expect(r).toBeNull();
  });
});
