// Find/replace query mechanics (EDIT-09, D-16). The FindReplacePanel is the only
// bespoke piece — the search LOGIC is @codemirror/search's. These two helpers pin the
// exact query shape the panel ships (plain-text, literal, match-case toggle; NEVER regex
// or whole-word) so both the panel and its tests build the query one way.

import type { EditorState } from "@codemirror/state";
import { SearchQuery } from "@codemirror/search";

/** The panel's query: plain-text LITERAL search + optional match-case (D-16 scope lock —
 *  no regexp, no wholeWord). `replace` carries the replacement for replaceNext/replaceAll. */
export function literalQuery(search: string, caseSensitive: boolean, replace = ""): SearchQuery {
  return new SearchQuery({ search, caseSensitive, literal: true, replace });
}

/** Every match of `query` in `state`, document order — drives the "n of m" count and the
 *  current-match highlight. Empty/invalid query → no matches. */
export function matchRanges(
  query: SearchQuery,
  state: EditorState,
): { from: number; to: number }[] {
  if (!query.valid) return [];
  return [...query.getCursor(state)].map(({ from, to }) => ({ from, to }));
}
