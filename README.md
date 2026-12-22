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
npx @premisa/cli demo
cd premisa-demo && npx @premisa/cli
```

`npx @premisa/cli demo` creates `./premisa-demo`. The second command opens that example. The interface listens on `127.0.0.1:4319`. `--no-open` does not open the browser. `PREMISA_PORT` changes the port.

The interface, CLI and demo default to English. Use `premisa demo --lang es` or `premisa init --lang es` for Spanish. You can also change the language later in Settings.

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
4. **Generate files.** Premisa exports the confirmed items to the destinations enabled in Ajustes.

## Commands

| Command | What it does |
| --- | --- |
| `premisa init [dir]` | Creates an empty `.premisa/`. In a terminal it asks which files to generate. `--destinations agents,claude,speckit` chooses without asking. `--lang es` or `--lang en` sets the project language. Default: English. |
| `premisa demo [dir]` | Creates an example project ready to open. Default: `./premisa-demo`. If the directory exists and has files, it does not touch anything and exits with an error. `--lang es` or `--lang en` chooses the demo language. Default: English. |
| `premisa check [dir]` | Validates items, references and sources. Exits with an error if it finds problems. |
| `premisa migrate [dir]` | Updates `.premisa/` to this version's format. `--dry-run` shows the change without writing. |
| `premisa export <archivo> [dir]` | Writes one generated file: `agents`, `claude`, `constitution` or `brief`. It does not write if `check` fails. |
| `premisa [dir] --no-open` | Opens the interface. `--no-open` does not open the browser. |

## What is in `.premisa/`

- `config.yml`: format version, layers, active destinations, language (`es` or `en`) and, if you want, the product text.
- `items/<ID>.md`: one file per item. The type is in the file. The ID does not change.
- `sources/`: the source notes. Each item points to a file and a line, for example `sources/notas.md#L8`.
- `brief.md`: written by the Spec Kit export.
- `premisa.lock`: hashes of the generated files.
- `.gitignore`: keeps `.backups/` out of git.

There are four types: business rules (BR), architecture (AR), data structures (DT) and quality rules (HR). In the file, status is `propuesto` or `confirmado`. In the interface, propuesto is shown as «por revisar». `severity` is `must` (Obligatoria) or `should` (Recomendada).

## What it exports

By default it exports confirmed items, and only to the destinations enabled in Ajustes. In the interface, Generar can include items that are still propuesto. Premisa writes inside marked blocks (`<!-- premisa:start -->` … `<!-- premisa:end -->`). Text outside those markers is kept. The interface shows the differences before writing.

- **AGENTS.md.** All quality rules, required or recommended, and the line that points to `.premisa/brief.md`.
- **CLAUDE.md** (optional). The line `@AGENTS.md`, so that Claude Code reads the same file. If `CLAUDE.md` already exists, Premisa does not modify it.
- **Spec Kit.** `.specify/memory/constitution.md` holds the required items for business, architecture and data structures. `.premisa/brief.md` holds the recommended ones, plus Producto, Glosario and Decisiones clave. What is already in the constitution is cited by ID.

The order when generating is AGENTS.md first and Spec Kit last.

## What v1 does not do

- Compare the context against specs, draw a relationship map, or list which files in the repo each item appears in.
- Import Word, PDF, Jira or Confluence. Loading is text or Markdown.
- Add types other than the four above.
- Export to other destinations, such as Copilot or Cursor's own instructions, or per-path rules.
- Dark theme, its own history, or a skill for agents. Git keeps the history.
- Run the quality rules. It leaves them written for the agent or for CI.
- Generate text with AI. The agent is yours.

## Requirements

Node.js 22 or newer.

## License

[MIT](LICENSE).

## English

Premisa is a local tool for loading, reviewing and exporting the context AI coding agents use. Everything lives in `.premisa/`; a person confirms each item, and Premisa writes only that into the files agents read. Git keeps the history.

It is for developers and teams, including regulated ones, who need a human to approve that context. The v1 exports Spec Kit, `AGENTS.md` and an optional `CLAUDE.md`. It does not run AI, execute quality rules, import office or ticket systems, or add other destinations.

Requires Node.js 22 or newer. MIT license. The installed command is `premisa`. Try it with `npx @premisa/cli demo`, then `cd premisa-demo && npx @premisa/cli`, or install it with `npm i -g @premisa/cli` and then run `premisa`.
