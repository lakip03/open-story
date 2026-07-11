# Open Story

## What This Is

Open Story is a free, MIT-licensed, fully open-source desktop app (Rust/Tauri; macOS, Linux, Windows) for writing screenplays end-to-end — from brainstorming an idea, through synopsis and structure, to a finished, industry-formatted script. It is the anti-Story-Architect: everything the paywall locks away is built in and open, all text is Fountain, every project is a plain-text/JSON bundle you fully own, and there is no AI beyond spell checking. Built for the author first, designed to become community-driven later.

## Core Value

A screenwriter can take a story from blank page to a finished, industry-formatted screenplay entirely offline, owning every byte in an open, human-readable file format — with no paywall and no lock-in.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

(None yet — ship to validate)

### Active

<!-- Current scope. v1 = "Editor + backbone". Everything else stays on the roadmap for later phases. -->

**v1 — Editor + backbone:**

- [ ] Formatted Fountain screenplay editor with industry-standard formatting
- [ ] `.oscreenplay` project format: working project is a plain **folder** on disk (Fountain + JSON + assets as sibling files, Git-native and diff-friendly); `.oscreenplay` file is a **zip** of that folder for sharing/email
- [ ] Save / open projects
- [ ] Export to PDF and to Fountain
- [ ] Timeline: whole story on one track; reorder beats; keep chronology and plot order in sync
- [ ] Character / relationship graph: allegiances, rivalries, family ties on a canvas; characters auto-detected from Fountain cues **and** manually addable for unwritten cast; graph updates as the cast grows
- [ ] Spell checking (the one and only "smart" feature)
- [ ] Keyboard shortcuts

**Post-v1 — stays on the roadmap:**

- [ ] Mind maps: infinite-canvas brainstorming of themes/beats/subplots, nodes linkable to scenes
- [ ] Corkboard & sticky notes: one note per character per beat; arrange along the timeline to see the emotional throughline
- [ ] Worlds map: factions, rules, history, lore — cross-linked to characters and places (node canvas)
- [ ] Locations: pin locations on a **node canvas** with extended info (layouts, mood, photos); jump to every scene set there
- [ ] Statistics: all stats about the movie (page/scene counts, runtime estimate, dialogue distribution, etc.)
- [ ] Cloud sync — Git integration (in-app commit/push/pull/versioning)
- [ ] Cloud sync — Google Drive
- [ ] Cloud sync — custom endpoints (community can connect their own storage)
- [ ] `.starc` import: migrate from Story Architect (reverse-engineered from real sample files the author will supply)
- [ ] Published, versioned open specification for `.oscreenplay` + a tiny parser library ("read it with our lib, or roll your own")
- [ ] Community infrastructure (contribution docs, issue templates, plugin/extension surface as it emerges)

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- **Any AI features beyond spell checking** — explicit product principle; the app is a tool the author controls, not an assistant
- **Real geographic maps / online map tiles (OpenStreetMap, etc.)** — "maps" are node/spatial canvases, not literal geography; keeps the app fully offline with no tile-provider dependency
- **Proprietary blobs / a database / any binary project file you can't open in a text editor** — violates the open, plain-text, Git-native promise
- **Web/mobile app** — desktop-first, standalone (Rust/Tauri) for macOS, Linux, Windows
- **Paywalled or cloud-gated features** — the entire reason this project exists is that the incumbent locks features behind a paywall

## Context

- **The frustration that sparked this:** Story Architect's genuinely useful features are locked behind a paywall, pushing the author back toward "plain old Google Docs." Open Story rebuilds those features fully open under MIT.
- **Positioning, in one word:** *everything* screenplay app — a single tool spanning the whole pipeline: brainstorming → idea → synopsis → finished product.
- **Fountain everywhere:** all text-bearing content uses the Fountain markup standard, which makes the format diff-friendly, Git-native, and interoperable with the wider screenwriting ecosystem.
- **Architectural insight from questioning:** because Locations, Worlds, Mind maps, and the Character/relationship graph are all node/canvas views (not geographic maps), they can share **one canvas engine** rather than four separate subsystems. The screenplay is the source of truth; JSON side-files enrich it; canvas views render relationships.
- **Format design tension resolved:** "single archive" vs. "diff-friendly, Git-native, text-editable" is reconciled by making the on-disk working format a plain **folder** (perfectly Git-native) and the `.oscreenplay` file a **zip** of it for portability. Location photos and other binary assets live as sibling files in the folder, not embedded blobs.
- **Community trajectory:** built for the author first; intended to become community-driven. Implication for now: keep code clean and well-documented and ship under MIT, but don't build heavy community/governance infrastructure prematurely.

## Constraints

- **Tech stack**: Rust + Tauri, standalone desktop — Author's explicit choice; cross-platform (macOS/Linux/Windows) with a small native footprint and no server dependency
- **License**: MIT, fully open source — Core identity of the project; everything the incumbent paywalls must be free and open here
- **Offline-first**: All core functionality works with no internet — It's a local authoring tool; sync is optional and post-v1; "maps" are offline canvases
- **Text standard**: Fountain for all text content — Ensures plain-text, diff-friendly, interoperable, human-readable output
- **Openness**: Plain text + JSON only; documented, versioned, open `.oscreenplay` spec; no proprietary/binary project blobs — "Nothing you can't open in any text editor"; roll-your-own parser must be possible
- **Product principle**: No AI beyond spell checking — Deliberate scope boundary
- **Compatibility**: Best-effort `.starc` migration (post-v1) — Lower switching cost for Story Architect users; format is undocumented so it must be reverse-engineered from samples

## Key Decisions

<!-- Decisions that constrain future work. Add throughout project lifecycle. -->

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| v1 = Editor + backbone (editor, format, PDF/Fountain export, timeline, character graph) | Deliver a genuinely usable writing tool first; layer the visual/worldbuilding tools after | — Pending |
| Working format = plain folder; `.oscreenplay` = zip of it | Reconciles "single archive" with "diff-friendly, Git-native, text-editable"; binary assets live as sibling files, not embedded blobs | — Pending |
| "Maps" are node/spatial canvases, not geographic maps | Fits fiction/worldbuilding, stays fully offline, no tile-provider dependency | — Pending |
| One shared canvas engine for graph / mind maps / worlds / locations | These are all node canvases; one engine instead of four subsystems | — Pending |
| Characters: auto-detect from Fountain cues **+** manual add for unwritten cast | Cast list stays in sync with the script yet supports planned-but-unwritten characters | — Pending |
| Cloud sync (Git/Drive/custom endpoints) deferred to post-v1 | Local-first app must be solid first; on-disk format is already Git-native | — Pending |
| `.starc` import deferred to post-v1; reverse-engineered from author's sample files | Not a switching blocker for v1; format is undocumented | — Pending |
| No AI beyond spell checking | Explicit product principle | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-07-11 after initialization*
