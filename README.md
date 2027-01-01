Español: [README.es.md](https://github.com/manvandrade/premisa/blob/main/README.es.md)

# Premisa

[![npm version](https://img.shields.io/npm/v/@premisa/cli)](https://www.npmjs.com/package/@premisa/cli)
[![CI](https://github.com/manvandrade/premisa/actions/workflows/ci.yml/badge.svg)](https://github.com/manvandrade/premisa/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/manvandrade/premisa/blob/main/LICENSE)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](https://nodejs.org/)

Premisa is a local tool for loading, reviewing and exporting the context that a project's AI agents use.
The context lives in files inside `.premisa/`. A person confirms it and Premisa writes it into the files the agents read. There is no database: git keeps the history.

![Premisa](https://raw.githubusercontent.com/manvandrade/premisa/main/docs/images/premisa-demo.png)

## Who it is for

Developers and teams, including those at large or regulated companies, who work with AI agents and need a person to review the context before an agent uses it.

## Installation

Node.js 22 or newer is required.

```bash
npx @premisa/cli demo returns-api --lang en
cd returns-api && npx @premisa/cli
```

`npx @premisa/cli demo returns-api --lang en` creates the English example in `./returns-api`. The second command opens it. The interface listens on `127.0.0.1:4319`. `--no-open` does not open the browser. `PREMISA_PORT` changes the port.

Spanish is also supported: `npx @premisa/cli demo --lang es`, and the language selector in Settings.

The installed command is `premisa`.

To have the `premisa` command in any folder:

```bash
npm i -g @premisa/cli
premisa
```

## Flow

1. **Add context.** You paste notes or create an item by hand. From the interface, Premisa builds a prompt so your agent writes items in `.premisa/items/`.
2. **Review.** What is new stays propuesto. The interface shows the item, its source and the format errors.
3. **Confirm.** Only a person sets an item to confirmado.
4. **Generate files.** Premisa exports the confirmed items to the destinations enabled in Settings.

## Commands

| Command | What it does |
| --- | --- |
| `premisa init [dir]` | Creates an empty `.premisa/`. In a terminal it asks which files to generate. `--destinations agents,claude,grok-build,copilot,speckit` chooses without asking. `--lang es` or `--lang en` sets the project language. Default: English. Without a terminal, `premisa init` turns on the destinations detected in the repo; `--destinations` always wins. |
| `premisa demo [dir]` | Creates an example project ready to open. Default: `./premisa-demo`. If the directory exists and has files, it does not touch anything and exits with an error. `--lang es` or `--lang en` chooses the demo language. Default: English. |
| `premisa check [dir]` | Validates items, references and sources. Exits with an error if it finds problems. |
| `premisa migrate [dir]` | Updates `.premisa/` to this version's format. `--dry-run` shows the change without writing. |
| `premisa export <file> [dir]` | Writes one generated file: `agents`, `claude`, `constitution`, `brief`, or a Grok Build / Copilot file. `grok-build` and `copilot` write every current file of that destination. It does not write if `check` fails. |
| `premisa [dir] --no-open` | Opens the interface. `--no-open` does not open the browser. |

## What is in `.premisa/`

- `config.yml`: format version, layers, active destinations, language (`es` or `en`) and, if you want, the product text.
- `items/<ID>.md`: one file per item. The type is in the file. The ID does not change.
- `sources/`: the source notes. Each item points to a file and a line, for example `sources/notas.md#L8`.
- `brief.md`: written by the Spec Kit export.
- `premisa.lock`: hashes of the generated files.
- `.gitignore`: keeps `.backups/` out of git.

There are four types: business rules (BR), architecture (AR), data structures (DT) and quality rules (HR). In the file, status is `propuesto` or `confirmado`. In the English interface, propuesto is shown as “Proposed”. `severity` is `must` (Required) or `should` (Recommended).

## What it exports

By default Premisa writes only `AGENTS.md`. CLAUDE.md, Grok Build, Copilot and Spec Kit are optional and stay off until you turn them on in Settings. It exports confirmed items, and only to the destinations enabled in Settings. In the interface, Generate can include items that are still propuesto. Premisa writes inside marked blocks (`<!-- premisa:start -->` … `<!-- premisa:end -->`). Text outside those markers is kept. The interface shows the differences before writing.

- **AGENTS.md.** All quality rules, required or recommended. With Spec Kit it points to `.specify/memory/constitution.md` and `.premisa/brief.md`. Without Spec Kit it points only to the brief.
- **CLAUDE.md** (optional). The line `@AGENTS.md`, so that Claude Code reads the same file. If `CLAUDE.md` already exists, Premisa does not modify it.
- **Spec Kit** (optional). `.specify/memory/constitution.md` holds the required items for business, architecture and data structures, and a line that points to `.premisa/brief.md`. The brief holds the recommended ones, plus Product, Glossary and Key decisions. Without Spec Kit, the brief holds every business, architecture and data item. Each exported item is labeled Required or Recommended.
- **Grok Build** (optional). One `.cursor/rules/premisa-<slug>.mdc` per glob in item `scope`. Example: `src/pagos/**` becomes `.cursor/rules/premisa-src-pagos.mdc` with `alwaysApply: false` and that glob. If AGENTS.md is off, `.cursor/rules/premisa.mdc` holds global items.
- **GitHub Copilot** (optional). One `.github/instructions/premisa-<slug>.instructions.md` per glob, with `applyTo`. If AGENTS.md is off, `.github/copilot-instructions.md` holds global items. Text outside the premisa markers is kept.

The order when generating is AGENTS.md first and Spec Kit last.

## Folio

Folio is Premisa's reviewer. It runs deterministic checks and points to the item, the evidence and a next step. It never confirms, edits or writes rules, never scores an item and never comments on security. If it finds nothing, it says nothing.

Folio checks item format, similar duplicate titles, references, quality-rule scripts that `package.json` does not list, and scope globs that match no files when a folder with a similar name exists. It does not use AI, the network or telemetry.

## What v1 does not do

- Compare the context against specs, draw a relationship map, or list which files in the repo each item appears in.
- Import Word, PDF, Jira or Confluence. Loading is text or Markdown.
- Add types other than the four above.
- Dark theme, its own history, or a skill for agents. Git keeps the history.
- Run the quality rules. It leaves them written for the agent or for CI.
- Generate text with AI. The agent is yours.

## Requirements

Node.js 22 or newer.

## License

[MIT](LICENSE).
