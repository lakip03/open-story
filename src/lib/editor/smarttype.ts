// SmartType — context-aware autocomplete (EDIT-02, D-13, D-14). A single
// @codemirror/autocomplete override source reading THE line classifier
// (classifyDoc) — no second element-truth source. On a cue line it suggests
// known character names; after INT./EXT. it suggests known locations; after the
// slugline's " - " it suggests times of day; on transition lines it suggests
// transitions. Doc-derived entries merge with the industry defaults so a blank
// script still helps (D-14). Enter/Tab accept via plan 01-04's completionStatus
// guard; Esc dismiss comes with the default keymap.

import { type EditorState } from "@codemirror/state";
import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { classifyDoc } from "./classify";

export type SmartKind = "character" | "location" | "time" | "transition";

/** Industry-standard sets merged with doc-derived entries (D-14). */
export const DEFAULT_TIMES = ["DAY", "NIGHT", "DUSK", "DAWN", "CONTINUOUS"];
export const DEFAULT_TRANSITIONS = [
  "CUT TO:",
  "FADE IN:",
  "FADE OUT.",
  "FADE TO BLACK.",
  "DISSOLVE TO:",
  "SMASH CUT TO:",
];

// Line starts with a scene-type keyword (INT./EXT./EST./I-E), case-insensitive.
const SCENE_START = /^\s*(int\.?\/ext|int|ext|est|i[-/]e)[.\s]/i;
// The scene-type prefix to strip when reading the location out of a slugline.
const SCENE_PREFIX = /^\s*(int\.?\/ext|int|ext|est|i[-/]e)[.\s]+/i;

/** The SmartType context at `pos`, or null where nothing should be suggested. */
export function contextAt(state: EditorState, pos: number): SmartKind | null {
  const line = state.doc.lineAt(pos);
  const text = line.text;

  // Scene-heading line → location before the " - " separator, time after it.
  if (SCENE_START.test(text)) {
    const sep = text.indexOf(" - ");
    const col = pos - line.from;
    return sep >= 0 && col > sep + 2 ? "time" : "location";
  }

  // Character / transition, once the classifier can see them.
  const lines = state.doc.toString().split("\n");
  const cls = classifyDoc(lines)[line.number - 1]?.type;
  if (cls === "character") return "character";
  if (cls === "transition") return "transition";

  // Cue-in-progress: the writer is typing an uppercase (or @-forced) name on a
  // fresh line whose next line is still blank, so Fountain (and the classifier)
  // can't recognize a cue yet — it needs a non-blank line below or a leading @
  // (classify.ts:191). If we've reached here the classifier already didn't call
  // it a cue, so a still-blank line below is implied. Fire the character context
  // so SmartType shows in the natural top-down flow; the doc-derived-only option
  // list keeps the popup closed on a fresh script with no matching name.
  const trimmed = text.trim();
  const blankAbove = line.number === 1 || lines[line.number - 2]?.trim() === "";
  const looksLikeCue =
    trimmed.startsWith("@") ||
    (trimmed.length > 0 && trimmed === trimmed.toUpperCase() && /[A-Za-z]/.test(trimmed));
  if (blankAbove && looksLikeCue) return "character";
  return null;
}

/** Start of the segment being completed on the cursor line (what a chosen option
 *  replaces): after the scene-type prefix, after " - ", or after a forcing mark. */
function segmentStart(kind: SmartKind, state: EditorState, pos: number): number {
  const line = state.doc.lineAt(pos);
  const text = line.text;
  if (kind === "location") {
    const m = text.match(SCENE_PREFIX);
    return line.from + (m ? m[0].length : 0);
  }
  if (kind === "time") {
    const sep = text.indexOf(" - ");
    return line.from + (sep >= 0 ? sep + 3 : 0);
  }
  // character (@) or transition (>): skip leading whitespace + optional mark.
  const m = text.match(kind === "character" ? /^\s*@?/ : /^\s*>?/);
  return line.from + (m ? m[0].length : 0);
}

const dedup = (arr: string[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of arr) {
    const k = s.toLowerCase();
    if (s && !seen.has(k)) (seen.add(k), out.push(s));
  }
  return out;
};

/** Cue name: strip a leading @, a trailing dual-dialogue ^, and a trailing (V.O.)-style extension. */
const cueName = (raw: string): string =>
  raw
    .trim()
    .replace(/^@/, "")
    .replace(/\^\s*$/, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();

/** { location, time } parsed out of a slugline (forcing dot + scene-type prefix stripped). */
function sceneParts(raw: string): { loc: string; time: string } {
  const t = raw.trim().replace(/^\.(?!\.)/, "").replace(SCENE_PREFIX, "");
  const dash = t.indexOf(" - ");
  return dash >= 0
    ? { loc: t.slice(0, dash).trim(), time: t.slice(dash + 3).trim() }
    : { loc: t.trim(), time: "" };
}

/** Doc-derived + default candidate list for a context (doc entries first, boosted). */
export function optionsFor(kind: SmartKind, state: EditorState): Completion[] {
  const lines = state.doc.toString().split("\n");
  const classes = classifyDoc(lines);
  // Never suggest the line the cursor is on (that's the text being typed).
  const curLine = state.doc.lineAt(state.selection.main.head).number;

  const docVals: string[] = [];
  for (const c of classes) {
    if (c.line === curLine) continue;
    const text = lines[c.line - 1] ?? "";
    if (kind === "character" && c.type === "character") docVals.push(cueName(text));
    else if (c.type === "scene_heading" && (kind === "location" || kind === "time")) {
      const p = sceneParts(text);
      const v = kind === "location" ? p.loc : p.time;
      if (v) docVals.push(v);
    } else if (kind === "transition" && c.type === "transition") {
      docVals.push(text.trim().replace(/^>\s*/, ""));
    }
  }

  const doc = dedup(docVals);
  const defaults = kind === "time" ? DEFAULT_TIMES : kind === "transition" ? DEFAULT_TRANSITIONS : [];
  const docSet = new Set(doc.map((s) => s.toLowerCase()));
  const extra = defaults.filter((d) => !docSet.has(d.toLowerCase()));

  // Doc entries rank ahead of defaults (boost 1 vs 0); CM6 then scores prefix
  // matches ahead of substring matches within each.
  return [
    ...doc.map((label) => ({ label, boost: 1 })),
    ...extra.map((label) => ({ label, boost: 0 })),
  ];
}

/** The autocompletion override source (RESEARCH Pattern 3). Appears from the first
 *  typed character; returns null when no candidate matches so the popup only shows
 *  while matches exist (D-13). CM6 does the live filtering/ranking + accept/dismiss. */
export function smartType(ctx: CompletionContext): CompletionResult | null {
  const kind = contextAt(ctx.state, ctx.pos);
  if (!kind) return null;
  const from = segmentStart(kind, ctx.state, ctx.pos);
  if (from === ctx.pos && !ctx.explicit) return null; // nothing typed yet
  const options = optionsFor(kind, ctx.state);
  const typed = ctx.state.sliceDoc(from, ctx.pos).toLowerCase();
  if (typed && !options.some((o) => o.label.toLowerCase().includes(typed))) return null;
  return { from, options, validFor: /^[\w.'\- ]*$/ };
}

export const smartTypeExt = autocompletion({ override: [smartType], defaultKeymap: true });
