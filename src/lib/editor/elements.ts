// The Tab/Enter element engine — Final Draft emulation over the canonical Fountain
// buffer (D-01). There is ONE element-truth source: classifyDoc from ./classify.
// These commands never keep a parallel element state; they WRITE text until the
// classifier agrees (D-01), uppercasing in the buffer (D-02) and inserting the
// grammar's required blank lines (D-03) — all in one transaction per gesture so
// every auto-format is a single undo step (EDIT-10, RESEARCH Pitfall 4).

import { Prec, StateEffect, StateField } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { acceptCompletion, completionStatus } from "@codemirror/autocomplete";
import { writable } from "svelte/store";
import { classifyDoc, CYCLE_ORDER, type FountainElement } from "./classify";

/** Final Draft element-to-follow defaults — the element Enter advances to (D-01). */
export const ADVANCE_MAP: Record<string, FountainElement> = {
  scene_heading: "action",
  action: "action",
  character: "dialogue",
  parenthetical: "dialogue",
  dialogue: "dialogue", // Enter continues the speech; a blank line exits (see advanceElement)
  transition: "scene_heading",
};

/** Writer-facing display names for the six cyclable elements (status bar + menu). */
export const ELEMENT_NAMES: Record<string, string> = {
  scene_heading: "Scene Heading",
  action: "Action",
  character: "Character",
  dialogue: "Dialogue",
  parenthetical: "Parenthetical",
  transition: "Transition",
};

// Forcing mark per type, inserted ONLY when inference alone wouldn't match (D-02).
const MARK: Partial<Record<FountainElement, string>> = {
  scene_heading: ".",
  character: "@",
  transition: ">",
  action: "!",
};
const UPPERCASE = new Set<FountainElement>(["scene_heading", "character", "transition"]);
// Advancing out of these stays inside the dialogue block (single newline); every
// other advance crosses a block boundary and needs Fountain's blank line (D-03).
const STAY_IN_BLOCK = new Set<FountainElement>(["character", "parenthetical", "dialogue"]);

/** Cased + paren-wrapped raw content for a target type, existing forcing mark stripped. */
function styleContent(orig: string, type: FountainElement, keepCase: boolean): string {
  // ponytail: strip a single leading forcing mark — re-cycling a forced line.
  let c = orig.replace(/^[!@>~]/, "").replace(/^\.(?=[^.])/, "");
  if (!keepCase && UPPERCASE.has(type)) c = c.toUpperCase();
  if (type === "parenthetical") {
    const t = c.trim();
    if (!/^\(.*\)$/.test(t)) c = `(${t})`;
  }
  return c;
}

/** Add the forcing mark iff the classifier wouldn't already resolve `content` to `type`
 *  in `trialLines` (single-pass check — no retry loop, threat T-01-08). */
function withForcingMark(
  trialLines: string[],
  checkIdx: number,
  content: string,
  type: FountainElement,
): string {
  trialLines[checkIdx] = content;
  if (classifyDoc(trialLines)[checkIdx].type !== type && MARK[type]) {
    return MARK[type]! + content;
  }
  return content;
}

// --- pendingElement: the element a not-yet-typed (blank) line is waiting to become.
// One slot, remapped through edits, cleared once the line gains classifier-resolvable
// content. This is the only per-line element state, and it's never written to disk
// (D-03: UI state only, zero hidden bytes).
const setPending = StateEffect.define<{ pos: number; element: FountainElement }>();

export const pendingElement = StateField.define<{ pos: number; element: FountainElement } | null>({
  create: () => null,
  update(val, tr) {
    let fresh = false;
    for (const e of tr.effects) if (e.is(setPending)) ((val = e.value), (fresh = true));
    // A fresh pos is already in new-doc coords; only older ones remap through edits.
    if (val && !fresh && tr.docChanged) val = { ...val, pos: tr.changes.mapPos(val.pos) };
    if (val && tr.newDoc.lineAt(val.pos).text.trim() !== "") val = null;
    return val;
  },
});

/** The element of the cursor line: the classifier's verdict, or the pending element
 *  for a blank line that hasn't taken shape yet (D-01). */
export function currentElement(state: EditorView["state"]): FountainElement {
  const head = state.selection.main.head;
  const lineNo = state.doc.lineAt(head).number;
  const cls = classifyDoc(state.doc.toString().split("\n"))[lineNo - 1].type;
  if (cls === "blank") {
    const p = state.field(pendingElement, false);
    if (p && state.doc.lineAt(p.pos).number === lineNo) return p.element;
  }
  return cls;
}

/** The single write path (Tab, the element menu, SmartType commits): rewrite line
 *  `lineNo` to `type` with D-02 casing/marks and any Fountain blank-line context,
 *  in one transaction. */
export function rewriteLineTo(
  view: EditorView,
  lineNo: number,
  type: FountainElement,
  keepCase = false,
): boolean {
  if (view.composing) return false;
  const { state } = view;
  const lines = state.doc.toString().split("\n");
  const idx = lineNo - 1;

  let content = styleContent(lines[idx], type, keepCase);
  const blockLevel = type === "scene_heading" || type === "character" || type === "transition";
  const insertBlank = blockLevel && idx > 0 && lines[idx - 1].trim() !== "";

  const trial = lines.slice();
  if (insertBlank) trial.splice(idx, 0, "");
  content = withForcingMark(trial, insertBlank ? idx + 1 : idx, content, type);

  const line = state.doc.line(lineNo);
  const insert = (insertBlank ? "\n" : "") + content;
  view.dispatch({
    changes: { from: line.from, to: line.to, insert },
    selection: { anchor: line.from + insert.length },
    userEvent: "input.format",
  });
  return true;
}

/** Enter: commit the current line (D-02), insert the grammar-correct newline(s) (D-03),
 *  and mark the fresh line pending the ADVANCE_MAP element — one undo step. */
export function advanceElement(view: EditorView): boolean {
  if (view.composing) return false;
  const { state } = view;
  const lines = state.doc.toString().split("\n");
  const lineNo = state.doc.lineAt(state.selection.main.head).number;
  const idx = lineNo - 1;
  const cur = currentElement(state);

  // Commit the current line (casing/marks only — the line is already placed).
  const committed = withForcingMark(lines.slice(), idx, styleContent(lines[idx], cur, false), cur);
  const newlines = STAY_IN_BLOCK.has(cur) ? "\n" : "\n\n";
  // Double-Enter on an empty dialogue line exits the speech (the blank line is itself
  // the block separator, so this still uses the single-newline path above).
  const next =
    cur === "dialogue" && lines[idx].trim() === "" ? "action" : ADVANCE_MAP[cur] ?? "action";

  const line = state.doc.line(lineNo);
  const insert = committed + newlines;
  const anchor = line.from + insert.length; // start of the new empty line
  view.dispatch({
    changes: { from: line.from, to: line.to, insert },
    selection: { anchor },
    effects: setPending.of({ pos: anchor, element: next }),
    userEvent: "input.format",
  });
  return true;
}

/** Tab: cycle the current line to the next of the six writer-facing types (CYCLE_ORDER). */
export function cycleElement(view: EditorView): boolean {
  if (view.composing) return false;
  const { state } = view;
  const lineNo = state.doc.lineAt(state.selection.main.head).number;
  const i = CYCLE_ORDER.indexOf(currentElement(state));
  return rewriteLineTo(view, lineNo, CYCLE_ORDER[(i + 1) % CYCLE_ORDER.length]);
}

// --- UI glue (D-04): status-bar element indicator + inline element menu. Kept here,
// not in App.svelte, so plan 01-05 can edit App.svelte in the same wave without collision.
/** Suggested Cmd/Ctrl+E binding — one constant so a rebind touches a single place. */
export const ELEMENT_MENU_KEY = "Mod-e";
/** Live element of the cursor line, for the status-bar indicator. */
export const currentElementStore = writable<FountainElement>("action");
/** Whether the inline element menu is open. */
export const elementMenuOpen = writable(false);
export const openElementMenu = () => elementMenuOpen.set(true);

let activeView: EditorView | null = null;
/** The mounted editor view — element menu / status bar reach it without App wiring. */
export const getActiveView = (): EditorView | null => activeView;

/** Editor extension: track the active view + push the cursor line's element to the store. */
export const elementStatus = EditorView.updateListener.of((u) => {
  activeView = u.view;
  if (u.docChanged || u.selectionSet) currentElementStore.set(currentElement(u.state));
});

/** Prec.highest so Tab/Enter beat the default keymap; the completion popup wins first
 *  (RESEARCH Pattern 2). Tab always returns true — never escapes to focus navigation. */
export const elementKeys = Prec.highest(
  keymap.of([
    {
      key: "Tab",
      run: (v) => (completionStatus(v.state) === "active" ? acceptCompletion(v) : (cycleElement(v), true)),
    },
    {
      key: "Enter",
      run: (v) => (completionStatus(v.state) === "active" ? acceptCompletion(v) : advanceElement(v)),
    },
    { key: ELEMENT_MENU_KEY, run: () => (openElementMenu(), true) },
  ]),
);
