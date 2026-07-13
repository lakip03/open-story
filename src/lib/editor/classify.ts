// THE Fountain line classifier — the single source of element truth for the whole
// editor (decorations, the Tab/Enter element engine, SmartType, the scene navigator).
// Pure functions over an array of line strings: no CM6 imports, trivially testable,
// shared by every consumer. We do NOT use fountain-js here — its tokens carry no
// source positions (RESEARCH Pitfall 2), so they cannot map back to editor lines.

export type FountainElement =
  | "scene_heading"
  | "action"
  | "character"
  | "dialogue"
  | "parenthetical"
  | "transition"
  | "section"
  | "synopsis"
  | "note"
  | "boneyard"
  | "page_break"
  | "centered"
  | "lyric"
  | "title_page"
  | "blank";

/** One classified line. `line` is the 1-based CM6 line number (feeds doc.line()). */
export interface LineClass {
  line: number;
  type: FountainElement;
}

export interface SceneIndex {
  scenes: { n: number; slug: string; line: number }[];
  sections: { depth: number; label: string; line: number }[];
}

/** Writer-facing element cycle (D-01 order). Plan 01-04's Tab-cycle consumes this. */
export const CYCLE_ORDER: FountainElement[] = [
  "scene_heading",
  "action",
  "character",
  "dialogue",
  "parenthetical",
  "transition",
];

const isBlank = (s: string) => s.trim() === "";
// Whole line is uppercase (ignoring non-letters) and has at least one letter.
const isUpper = (s: string) => {
  const t = s.trim();
  return t.length > 0 && t === t.toUpperCase() && /[A-Za-z]/.test(t);
};

const SCENE = /^(int\.?\/ext|int|ext|est|i\/e)[.\s]/i;

/**
 * Classify every line of a Fountain document. Line-local regex plus blank-line /
 * neighbour context, with span state for boneyard, notes, and the title page.
 * Precedence: span state → forced markers → structural → context inference → action.
 * Whitespace-only lines are `blank` but are NEVER dropped (D-03: what you see is
 * byte-for-byte what saves).
 */
export function classifyDoc(lines: readonly string[]): LineClass[] {
  const out: LineClass[] = [];
  let inBoneyard = false;
  let inNote = false;
  // Title page: a `Key: value` block only at document start, ending at the first blank.
  let inTitlePage = lines.length > 0 && /^[A-Za-z][\w ]*:(\s|$)/.test(lines[0]);
  let dialogueActive = false; // last non-blank was character/parenthetical/dialogue

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = i + 1;
    const push = (type: FountainElement) => out.push({ line, type });

    // --- span state first: boneyard /* */ and multiline notes [[ ]] can eat lines ---
    if (inBoneyard) {
      push("boneyard");
      if (raw.includes("*/")) inBoneyard = false;
      continue;
    }
    if (inNote) {
      push("note");
      if (raw.includes("]]")) inNote = false;
      continue;
    }
    // ponytail: line-level boneyard/notes (own-line or spanning) — inline mid-action
    // markers aren't split; upgrade to char-range tracking if export fidelity needs it.
    if (/^\s*\/\*/.test(raw) && !raw.includes("*/")) {
      inBoneyard = true;
      push("boneyard");
      continue;
    }
    if (/^\s*\/\*.*\*\/\s*$/.test(raw)) {
      push("boneyard");
      continue;
    }
    if (/^\s*\[\[/.test(raw) && !raw.includes("]]")) {
      inNote = true;
      push("note");
      continue;
    }
    if (/^\s*\[\[.*\]\]\s*$/.test(raw)) {
      push("note");
      continue;
    }

    // --- title page block (document head only) ---
    if (inTitlePage) {
      if (isBlank(raw)) {
        inTitlePage = false;
        push("blank");
      } else {
        push("title_page");
      }
      continue;
    }

    if (isBlank(raw)) {
      dialogueActive = false;
      push("blank");
      continue;
    }

    // --- forced markers (highest precedence structural intent) ---
    if (/^\s*!/.test(raw)) {
      dialogueActive = false;
      push("action");
      continue;
    }
    if (/^\s*@/.test(raw)) {
      dialogueActive = true;
      push("character");
      continue;
    }
    if (/^\.(?!\.)/.test(raw)) {
      dialogueActive = false;
      push("scene_heading");
      continue;
    }
    if (/^\s*>.*<\s*$/.test(raw)) {
      dialogueActive = false;
      push("centered");
      continue;
    }
    if (/^\s*>/.test(raw)) {
      dialogueActive = false;
      push("transition");
      continue;
    }
    if (/^\s*~/.test(raw)) {
      dialogueActive = false;
      push("lyric");
      continue;
    }

    // --- structural (page break BEFORE synopsis: 3+ '=' vs a single '=') ---
    if (/^\s*={3,}\s*$/.test(raw)) {
      dialogueActive = false;
      push("page_break");
      continue;
    }
    if (/^\s*=/.test(raw)) {
      dialogueActive = false;
      push("synopsis");
      continue;
    }
    if (/^\s*#+/.test(raw)) {
      dialogueActive = false;
      push("section");
      continue;
    }

    // --- context-dependent inference ---
    const blankAbove = i === 0 || isBlank(lines[i - 1]);
    const blankBelow = i + 1 >= lines.length || isBlank(lines[i + 1]);
    const nonBlankBelow = i + 1 < lines.length && !isBlank(lines[i + 1]);

    if (SCENE.test(raw)) {
      dialogueActive = false;
      push("scene_heading");
      continue;
    }
    if (isUpper(raw) && raw.trim().endsWith("TO:") && blankAbove && blankBelow) {
      dialogueActive = false;
      push("transition");
      continue;
    }
    if (dialogueActive && /^\s*\(.*\)\s*$/.test(raw)) {
      push("parenthetical");
      continue;
    }
    if (isUpper(raw) && blankAbove && nonBlankBelow) {
      dialogueActive = true;
      push("character");
      continue;
    }
    if (dialogueActive) {
      push("dialogue");
      continue;
    }

    push("action");
  }

  return out;
}

/** Scene headings (1-based order) and `#` sections, in document order (EDIT-08). */
export function buildSceneIndex(
  classes: readonly LineClass[],
  lines: readonly string[],
): SceneIndex {
  const scenes: SceneIndex["scenes"] = [];
  const sections: SceneIndex["sections"] = [];
  let n = 0;
  for (const c of classes) {
    const text = lines[c.line - 1] ?? "";
    if (c.type === "scene_heading") {
      scenes.push({ n: ++n, slug: text.trim().replace(/^\.(?!\.)/, "").trim(), line: c.line });
    } else if (c.type === "section") {
      const m = text.match(/^\s*(#+)\s*(.*)$/);
      sections.push({
        depth: m ? m[1].length : 1,
        label: (m ? m[2] : text).trim(),
        line: c.line,
      });
    }
  }
  return { scenes, sections };
}
