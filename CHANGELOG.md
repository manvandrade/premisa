# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Folio, a deterministic reviewer that reports check findings in Review and in `premisa check`. It does not use AI or the network, and it never confirms or edits items.

## [0.3.0] - 2026-12-31

### Added

- Optional Grok Build and GitHub Copilot destinations. Each glob in item `scope` writes one path file (`.cursor/rules/premisa-<slug>.mdc` and `.github/instructions/premisa-<slug>.instructions.md`). When AGENTS.md is off, a general rule holds global items.

### Changed

- By default Premisa writes only `AGENTS.md`. Spec Kit is no longer on unless Settings or `destinations.speckit` turns it on. CLAUDE.md, Grok Build and Copilot stay optional.
- Add Node 26 to the CI test matrix while keeping Node >=22 compatibility.

## [0.2.3] - 2026-12-23

### Added

- Confirming a proposal can mark overlapping confirmed rules as superseded so they leave the exported files and stay in `.premisa/items/`.

### Changed

- The item file view shows frontmatter values in the UI language. Copy still copies the original file.
- With Spec Kit on, `AGENTS.md` points to `.specify/memory/constitution.md` for required business, architecture and data rules, and to `.premisa/brief.md` for recommended rules, product, glossary and key decisions. The constitution points back to the brief. The brief no longer repeats required rule text or cites those ids. Without Spec Kit, `AGENTS.md` still points only to the brief, and the brief holds every confirmed business, architecture and data item. Each exported item shows its severity.

## [0.2.2] - 2026-12-23

### Changed

- The English README was cleaned up, with English demo commands, UI labels and screenshot.

## [0.2.1] - 2026-12-22

### Added

- Exported `AGENTS.md`, `.premisa/brief.md` and `.specify/memory/constitution.md` follow the project language.

## [0.2.0] - 2026-12-22

### Added

- CLI `--lang` for `init` and `demo`, shared ES/EN labels in core, and an English returns-api demo.
- ES/EN interface strings and a Settings language selector that saves `language` in `.premisa/config.yml`.
- English is the default language for the CLI, the demo and the interface. `--lang es` selects Spanish.

### Fixed

- Review, item errors, Settings save failures, the save toast and the copied extract prompt now follow the interface language.
- Schema and YAML errors shown in the Spanish interface are translated instead of remaining in English.
- The Architecture view lists configured layers in the interface language.
- Review's Open source button opens the cited source file.

## [0.1.6] - 2026-12-21

### Added

- Review shows confirmed items that overlap the current proposal (same type, linked by `related`, shared `applies_to`, or the same `flow`), so contradictions can be checked before confirming.

### Fixed

- Item files and long Si/Then text no longer stretch the item screen past the viewport or push Related off-screen. Review stacks Si/Then when the detail panel is narrow.

## [0.1.5] - 2026-12-20

### Changed

- On stacked Review layouts, the item detail appears above the list.
- The returns-api demo now includes proposed `BR-004`, a Commercial request for a 60-day return window for registered customers.

### Fixed

- Exporting `AGENTS.md` with Spec Kit off now also writes `.premisa/brief.md`, so confirmed business, architecture and data items still reach the agent and the pointer in `AGENTS.md` is not left dangling.
- Sidebar, shell and Review spacing so menu labels, badges, metadata and field columns stay separated, and Review stacks until the detail panel has room.
- Review now opens and changes type filters at the top of the page, without jumping to the selected row.
- Board summary stays readable when the content area is narrow: status counts no longer overlap the source, type and export figures.

## [0.1.4] - 2026-12-17

### Removed

- Recent activity section from the board (git history remains the source of truth).

## [0.1.3] - 2026-12-16

### Changed

- Node.js 22 or newer is now required. Node 20 reached end of life in April 2026.

## [0.1.2] - 2026-12-16

### Changed

- The demo project created by `premisa demo` is now named returns-api.

## [0.1.1] - 2026-12-16

### Changed

- The README is now in English, with badges and a demo screenshot. The Spanish version is in README.es.md on GitHub.

## [0.1.0] - 2026-12-15

First public release. Premisa loads, reviews and exports the context AI coding agents use. A person confirms every item. Premisa does not generate text with AI, and it does not run quality rules.

### Added

- Published on npm as `@premisa/cli`. The installed command is `premisa`.
- Local CLI and browser UI. Context lives as files in `.premisa/`. Git is the history. There is no database.
- Four item types, each with its own view: business rules (BR), architecture with layers and patterns (AR), data structures (DT) and quality rules (HR).
- Every item starts as `propuesto`. Only a person can set it to `confirmado`. Confirmed items are not rewritten by a later import.
- Immutable ids and a source (file and line) on every item. Optional `origin`, `scope` and `severity` (`must` or `should`; a missing severity is treated as `should`). Architecture items can record a decision, its reason and a rejected alternative. Data items can record a definition. Config can record a product blurb.
- Add context by pasting notes. Premisa builds a prompt for the user's own agent to write proposed items, or the user can create an item by hand.
- Review of proposed items, their source and format errors, then confirmation.
- Export of confirmed items into marked blocks (`<!-- premisa:start -->` … `<!-- premisa:end -->`), with a diff before writing. Text outside the markers is kept. The UI can include proposed items. Only destinations enabled in Settings are written. Each generated file lists the ids it contains, and `.premisa/premisa.lock` stores their hashes. The same text is not repeated across generated files.
- Destinations, in this order: `AGENTS.md` first (every quality rule, plus a pointer to `.premisa/brief.md`), optional `CLAUDE.md` (the line `@AGENTS.md`; an existing file is left untouched), and Spec Kit last (`.specify/memory/constitution.md` for must items of business, architecture and data structures; `.premisa/brief.md` for should items of those types, plus product, glossary and key decisions, citing constitution ids instead of repeating them).
- Commands: `premisa` (UI on `127.0.0.1`, `--no-open` skips the browser, `PREMISA_PORT` changes the port), `init`, `demo`, `check`, `migrate` (`--dry-run` prints the change without writing) and `export`.
- Example project from `premisa demo`. The server listens only on `127.0.0.1`, requires a session token, and checks `Host` and `Origin` so another page cannot drive it.
- Node.js 20 or newer.
