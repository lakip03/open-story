---
phase: 01-write-save-a-formatted-screenplay
plan: 09
subsystem: ui
tags: [codemirror, autocomplete, fountain, smarttype, svelte]

# Dependency graph
requires:
  - phase: 01-write-save-a-formatted-screenplay
    provides: "SmartType autocomplete source over classifyDoc (EDIT-02, D-13/D-14); line classifier"
provides:
  - "SmartType fires for a character-cue-in-progress in the natural top-down writing flow (blank line above, still-blank line below)"
  - "Dead pendingElement path removed from smarttype.ts"
affects: [smarttype, autocomplete, editor]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "contextAt resolves character context from a syntactic cue heuristic (blankAbove + uppercase/@-forced) independent of the full-doc classifier, so autocomplete works before Fountain can recognize the cue"

key-files:
  created: []
  modified:
    - src/lib/editor/smarttype.ts
    - tests/smarttype.test.ts

key-decisions:
  - "Detect a cue-in-progress by syntax (blank line above + uppercase-or-@ line) rather than waiting for the classifier; the classifier needs a non-blank line below to see a cue, which never exists while first typing it"
  - "Character candidates stay doc-derived only (author decision) — the existing 'typed && no match' guard keeps the popup closed on a fresh script and opens it once a prior name matches"

patterns-established:
  - "Autocomplete context: prefer a cheap syntactic gate for in-progress lines the doc classifier can't yet resolve"

requirements-completed: [EDIT-02]

coverage:
  - id: D1
    description: "contextAt returns 'character' for an uppercase/@-forced cue typed on a fresh line (blank above, still-blank below) that the classifier calls action"
    requirement: "EDIT-02"
    verification:
      - kind: unit
        ref: "tests/smarttype.test.ts#'character' for an in-progress cue the classifier can't see yet"
        status: pass
    human_judgment: false
  - id: D2
    description: "smartType surfaces a matching prior character name (SARAH) for the in-progress cue prefix"
    requirement: "EDIT-02"
    verification:
      - kind: unit
        ref: "tests/smarttype.test.ts#smartType surfaces a matching prior name for the in-progress cue"
        status: pass
    human_judgment: false
  - id: D3
    description: "No character popup on a fresh script with no prior cue (doc-derived only)"
    requirement: "EDIT-02"
    verification:
      - kind: unit
        ref: "tests/smarttype.test.ts#no popup on a fresh script with no prior cue (doc-derived only)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Popup appears live while typing a new cue in the running editor (visual/interactive UAT this gap-closure exists to fix)"
    verification: []
    human_judgment: true
    rationale: "The unit tests prove contextAt/smartType logic headlessly; only a human typing in the running app can confirm the popup renders and accepts in the real CM6 editor — the exact UAT Gap 2 scenario."

# Metrics
duration: 4min
completed: 2026-07-13
status: complete
---

# Phase 01 Plan 09: SmartType Cue-in-Progress Summary

**SmartType autocomplete now fires while typing a new character cue in the natural top-down flow — contextAt recognizes an uppercase/@-forced name on a fresh line the Fountain classifier can't yet see as a cue, and the dead pendingElement fallback is deleted.**

## Performance

- **Duration:** ~4 min
- **Tasks:** 1 (TDD: RED + GREEN)
- **Files modified:** 2

## Accomplishments
- Closed UAT Gap 2: the SmartType popup never appeared when starting a new character cue top-down. Root cause was `contextAt` gating character context on the full-doc classifier, which labels an in-progress cue (uppercase, blank line below) as ACTION.
- Added a syntactic cue-in-progress branch to `contextAt`: `blankAbove && (starts with @ OR uppercase-with-a-letter)` → `"character"`, placed after the classifier's own character/transition verdicts.
- Deleted the dead `pendingElement` path (import + pending/pendingHere lines) — `ADVANCE_MAP` never yields character/transition so it could never fire; the new branch replaces its intent. `pendingElement` stays owned by `elements.ts`.
- Kept character candidates doc-derived only (author decision): the existing `typed && !options.some(...)` guard suppresses the popup on a fresh script and shows it the instant a prior name matches. `DEFAULT_TIMES`/`DEFAULT_TRANSITIONS` untouched.

## Task Commits

Each task was committed atomically (TDD):

1. **Task 1 (RED): failing cue-in-progress tests** - `0153f5c` (test)
2. **Task 1 (GREEN): cue-in-progress branch + dead-code removal** - `07dcca0` (feat)

No REFACTOR commit — the GREEN implementation was already minimal.

## Files Created/Modified
- `src/lib/editor/smarttype.ts` - Reworked `contextAt`: classifier verdicts first, then a syntactic cue-in-progress branch; removed the `pendingElement` import and dead pending path.
- `tests/smarttype.test.ts` - Added a `contextAt — character-cue-in-progress (Gap 2)` describe block: cue-in-progress → "character", smartType surfaces the prior name, fresh script → null.

## Decisions Made
- Detect a cue-in-progress by syntax rather than the classifier. Ordering guarantees existing tests hold: a `>`-forced transition still classifies as `transition` before the heuristic runs; an all-caps action line is harmless (no matching doc name → popup stays closed).

## Deviations from Plan
None - plan executed exactly as written.

## Issues Encountered
- The worktree ships without `node_modules`; symlinked the main checkout's `node_modules` to run Vitest. It is gitignored and not committed.

## Known Stubs
None.

## TDD Gate Compliance
RED (`0153f5c`, test) precedes GREEN (`07dcca0`, feat). Both gates present.

## Deferred Issues
Pre-existing `tsc --noEmit` errors in files this plan did not touch (`src/lib/editor/search.ts`, `src/lib/editor/setup.ts`, `src/lib/ipc.ts`, `tests/classify.test.ts` — missing `@types/node`, iterator downlevel). Out of scope for this gap-closure; logged, not fixed. No new type errors introduced in `smarttype.ts`.

## Next Phase Readiness
- SmartType character context now works in the natural writing flow; ready for interactive UAT re-test of Gap 2 (D4 above — human judgment).
- Full suite green: 44/44 Vitest tests pass (`pnpm exec vitest run`).

## Self-Check: PASSED
All modified files present; all task/metadata commits (`0153f5c`, `07dcca0`, `b6f2584`) found in git history.

---
*Phase: 01-write-save-a-formatted-screenplay*
*Completed: 2026-07-13*
