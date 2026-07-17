# Open Story

Open Story is a desktop app for writing screenplays, from the first loose idea through to a finished, industry-formatted script. It's free, MIT-licensed, and open source, it runs on macOS, Linux, and Windows, and everything works offline.

Your writing stays in plain text. A project is just a folder of Fountain files, JSON, and assets that you can open in any text editor, track in Git, or read with your own scripts. There's no proprietary project blob, no account to sign into, and no AI writing over your shoulder. The only "smart" feature is spell checking.

## Why it exists

A lot of screenwriting software locks its genuinely useful tools behind a paywall. Open Story rebuilds those tools in the open: the formatted editor, the exports, the story timeline, the character graph. The screenplay text is always the source of truth. The app styles it to look like a real script but never takes it over, so the file on disk is always plain Fountain you fully own.

## Status

Early, and under active development. There are no packaged downloads yet, so for now you build it from source (see below).

The editor and the project format are written and passing their tests. Pagination, PDF and Fountain export, the character graph, and the story timeline come next.

## What works now

- A Fountain editor that styles the plain text into industry formatting (Courier Prime, proper margins) as you type
- Tab and Enter to cycle screenplay elements: scene heading, action, character, dialogue, parenthetical, transition
- SmartType autocomplete for character names, locations, times of day, and transitions
- A scene outline sidebar that jumps you around the script
- Projects saved as a plain folder, with autosave, rolling backups, and crash recovery via atomic writes
- Inline spell checking
- Keyboard shortcuts for the common actions
- Builds and runs on all three operating systems

## On the roadmap

- Live pagination (US Letter, about 55 lines a page) with automatic (MORE) and (CONT'D)
- Submission-ready PDF export whose page breaks match the editor on every OS, plus byte-faithful Fountain export
- Dual dialogue, scene numbering, and a title-page editor
- A character and relationship graph on a canvas: the cast is detected from the script automatically, and you can add characters you haven't written yet
- A story timeline that keeps chronological order and script order in sync
- Packing a project into a single portable `.oscreenplay` file, and opening ones you receive

Further out: mind maps, a corkboard, worlds and locations canvases, statistics, optional Git and cloud sync, and a published spec for the file format. None of it is paywalled.

## The file format

While you work, a project is a plain folder on disk. It holds the script as a Fountain file, a `project.json` manifest, and any assets as ordinary sibling files. Location photos and other binaries live next to the text, not buried inside it. That keeps the whole thing diff-clean in Git and editable in any tool you like.

When you want to share a project, Open Story zips the folder into a single `.oscreenplay` file. Opening one unpacks it back into a folder. The manifest carries a format version, and keys it doesn't recognize are preserved when you save, so older projects keep opening as the format grows.

## Building from source

You'll need:

- Rust (stable) plus the [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS
- Node.js and [pnpm](https://pnpm.io/)

Then:

```sh
pnpm install
pnpm tauri dev      # run the app in development
pnpm tauri build    # produce a packaged build
```

To run the tests:

```sh
pnpm vitest run                                  # editor and parser tests
cargo test --manifest-path src-tauri/Cargo.toml  # Rust side
```

## Tech stack

- **Tauri v2** (Rust) for the desktop shell, native file access, and packaging
- **Svelte 5 + Vite + TypeScript** for the interface
- **CodeMirror 6** for the editor, with a custom Fountain formatting layer
- **fountain-js** for parsing
- Native webview spell checking

## License

MIT. See [LICENSE](./LICENSE).
