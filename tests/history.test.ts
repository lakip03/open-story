import { EditorState, type Transaction } from "@codemirror/state";
import { undo, redo, isolateHistory } from "@codemirror/commands";
import { expect, test } from "vitest";
import { baseExtensions } from "../src/lib/editor/setup";

// EDIT-10: CM6 history defaults to minDepth 100 and PRUNES older events. Each insert
// is isolated into its own history event, so a 500-event walkback only survives if
// setup.ts raised minDepth — this test fails on the stock default (RESEARCH Pitfall 1).

const EDITS = 500;

/** Headless target for StateCommands (no DOM in the node test environment).
 *  Closes over the holder — CM6 invokes `dispatch` unbound, so `this` is unusable. */
function target(state: EditorState) {
  const t = {
    state,
    dispatch(tr: Transaction) {
      t.state = tr.state;
    },
  };
  return t;
}

function typed(n: number): EditorState {
  let state = EditorState.create({ doc: "", extensions: baseExtensions });
  for (let i = 0; i < n; i++) {
    state = state.update({
      changes: { from: state.doc.length, insert: "x" },
      annotations: isolateHistory.of("full"), // one undo event per insert
    }).state;
  }
  return state;
}

test("500 single-char edits fully undo, step by step, to the original", () => {
  const t = target(typed(EDITS));
  expect(t.state.doc.length).toBe(EDITS);
  for (let i = 0; i < EDITS; i++) undo(t);
  expect(t.state.doc.toString()).toBe("");
});

test("500 redos restore the final text", () => {
  const t = target(typed(EDITS));
  for (let i = 0; i < EDITS; i++) undo(t);
  expect(t.state.doc.toString()).toBe("");
  for (let i = 0; i < EDITS; i++) redo(t);
  expect(t.state.doc.toString()).toBe("x".repeat(EDITS));
});
