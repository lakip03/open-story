import { EditorState, type ChangeSpec, type Transaction } from "@codemirror/state";
import { history, undo } from "@codemirror/commands";
import { describe, expect, test } from "vitest";
import { literalQuery, matchRanges } from "../src/lib/editor/search";

// The FindReplacePanel drives @codemirror/search with a plain-text LITERAL query and a
// match-case toggle only (D-16 — no regex, no whole-word). These tests pin the exact
// SearchQuery config the panel ships (literalQuery/matchRanges) and the one-transaction/
// one-undo invariant that replaceAll relies on (EDIT-10). EditorView can't mount in the
// node test env (no DOM), so we exercise the search PRIMITIVES headlessly — the same
// SearchQuery + one-transaction replace the panel's setSearchQuery + replaceAll command
// run against a live view at runtime (@codemirror/search replaceAll = a single dispatch).

const count = (search: string, doc: string, caseSensitive = false) =>
  matchRanges(literalQuery(search, caseSensitive), EditorState.create({ doc })).length;

/** Apply every match's replacement in ONE transaction — exactly what replaceAll dispatches. */
function replaceAllOnce(state: EditorState, search: string, replace: string): EditorState {
  const q = literalQuery(search, false, replace);
  const changes: ChangeSpec[] = matchRanges(q, state).map((m) => ({ ...m, insert: replace }));
  return state.update({ changes }).state;
}

/** Headless target for StateCommands (undo) — no DOM in the node test env. */
function target(state: EditorState) {
  const t = { state, dispatch: (tr: Transaction) => (t.state = tr.state) };
  return t;
}

describe("match-case toggle (D-16)", () => {
  const doc = "Sarah met sarah, and SARAH waved.";
  test("case-insensitive matches every casing", () => {
    expect(count("sarah", doc, false)).toBe(3);
  });
  test("match-case matches only the exact casing", () => {
    expect(count("sarah", doc, true)).toBe(1);
  });
});

describe("match count + replace-next", () => {
  test("3 occurrences report 3", () => {
    expect(count("cat", "cat cat cat")).toBe(3);
  });
  test("after replacing one match, 2 remain", () => {
    const q = literalQuery("cat", false, "dog");
    let state = EditorState.create({ doc: "cat cat cat" });
    const first = matchRanges(q, state)[0];
    state = state.update({ changes: { ...first, insert: "dog" } }).state;
    expect(matchRanges(q, state).length).toBe(2);
    expect(state.doc.toString()).toBe("dog cat cat");
  });
});

describe("replace-all is one undoable transaction (EDIT-10, D-16 fully undoable)", () => {
  test("N replacements → a single undo restores the exact original doc", () => {
    const original = "cat cat cat cat";
    const replaced = replaceAllOnce(
      EditorState.create({ doc: original, extensions: [history({ minDepth: 1_000_000 })] }),
      "cat",
      "dog",
    );
    expect(replaced.doc.toString()).toBe("dog dog dog dog");
    const t = target(replaced);
    expect(undo(t)).toBe(true);
    expect(t.state.doc.toString()).toBe(original);
  });
});

describe("queries are literal — no regex (D-16)", () => {
  test("regex metacharacters match only their literal characters", () => {
    const doc = "a.*b here, but aXXb is not it";
    const q = literalQuery(".*", false);
    const found = matchRanges(q, EditorState.create({ doc }));
    expect(found.length).toBe(1);
    expect(doc.slice(found[0].from, found[0].to)).toBe(".*");
  });
});
