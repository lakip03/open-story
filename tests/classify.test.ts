import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  classifyDoc,
  buildSceneIndex,
  CYCLE_ORDER,
  type FountainElement,
} from "../src/lib/editor/classify";

const corpus = join(dirname(fileURLToPath(import.meta.url)), "corpus");

/** Read a golden file into its lines exactly as CM6 would see them (one trailing
 *  newline is the file terminator, not an extra blank line). */
function lines(name: string): string[] {
  const raw = readFileSync(join(corpus, name), "utf8");
  return (raw.endsWith("\n") ? raw.slice(0, -1) : raw).split("\n");
}

// Expected element type for EVERY line (1-based order), per golden file.
const expected: Record<string, FountainElement[]> = {
  "title-scene-dialogue.fountain": [
    "title_page", "title_page", "blank",
    "scene_heading", "blank",
    "action", "blank",
    "character", "parenthetical", "dialogue", "blank",
    "character", "dialogue", "blank",
    "scene_heading", "blank",
    "transition", "blank",
    "scene_heading", "blank",
    "action",
  ],
  "structure.fountain": [
    "section", "section", "blank",
    "synopsis", "blank",
    "scene_heading", "blank",
    "note", "blank",
    "centered", "blank",
    "transition", "blank",
    "lyric", "blank",
    "page_break", "blank",
    "action",
  ],
  "boneyard-whitespace.fountain": [
    "scene_heading", "blank",
    "boneyard", "boneyard", "boneyard", "boneyard", "blank",
    "action", "blank",
    "action", "blank",
    "action",
  ],
};

describe("classifyDoc — per-line exact over the golden corpus", () => {
  for (const [name, want] of Object.entries(expected)) {
    test(name, () => {
      const ls = lines(name);
      expect(ls.length).toBe(want.length); // corpus/expectation drift guard
      const got = classifyDoc(ls).map((c) => c.type);
      expect(got).toEqual(want);
    });
  }
});

test("classifyDoc assigns one 1-based LineClass per input line, in order", () => {
  const ls = lines("structure.fountain");
  const got = classifyDoc(ls);
  expect(got.map((c) => c.line)).toEqual(ls.map((_, i) => i + 1));
});

test("buildSceneIndex extracts scenes and sections in document order", () => {
  const ls = lines("title-scene-dialogue.fountain");
  const { scenes } = buildSceneIndex(classifyDoc(ls), ls);
  expect(scenes).toEqual([
    { n: 1, slug: "INT. HOUSE - DAY", line: 4 },
    { n: 2, slug: "SNAP TO BLACK", line: 15 }, // forced-period marker stripped from slug
    { n: 3, slug: "EXT. GARDEN - NIGHT", line: 19 },
  ]);

  const ls2 = lines("structure.fountain");
  const { sections, scenes: s2 } = buildSceneIndex(classifyDoc(ls2), ls2);
  expect(sections).toEqual([
    { depth: 1, label: "Act One", line: 1 },
    { depth: 2, label: "Sequence A", line: 2 },
  ]);
  expect(s2).toEqual([{ n: 1, slug: "INT. OFFICE - DAY", line: 6 }]);
});

test("a bare '.' is a forced scene heading; '..' is the escape, not a heading", () => {
  expect(classifyDoc(["."])[0].type).toBe("scene_heading");
  expect(classifyDoc([".INT. HOUSE"])[0].type).toBe("scene_heading");
  expect(classifyDoc([".."])[0].type).not.toBe("scene_heading");
});

test("CYCLE_ORDER is the six writer-facing elements in D-01 order", () => {
  expect(CYCLE_ORDER).toEqual([
    "scene_heading",
    "action",
    "character",
    "dialogue",
    "parenthetical",
    "transition",
  ]);
});
