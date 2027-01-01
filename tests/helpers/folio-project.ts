import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

export function emptyFolioDir(prefix = 'premisa-folio-'): string {
  return mkdtempSync(path.join(tmpdir(), prefix))
}

export function writeFolioProject(
  root: string,
  items: Record<string, string>,
  options: { language?: 'en' | 'es'; sources?: Record<string, string>; packageJson?: unknown } = {},
): void {
  mkdirSync(path.join(root, '.premisa', 'items'), { recursive: true })
  mkdirSync(path.join(root, '.premisa', 'sources'), { recursive: true })
  writeFileSync(
    path.join(root, '.premisa', 'config.yml'),
    `format_version: 1\nname: folio-test\nlanguage: ${options.language ?? 'en'}\nlayers:\n  - API\n`,
  )
  const sources = options.sources ?? { 'notes.md': 'One rule lives on this line.\nA second line.\n' }
  for (const [name, text] of Object.entries(sources)) {
    writeFileSync(path.join(root, '.premisa', 'sources', name), text)
  }
  for (const [id, body] of Object.entries(items)) {
    writeFileSync(path.join(root, '.premisa', 'items', `${id}.md`), body)
  }
  if (options.packageJson !== undefined) {
    writeFileSync(path.join(root, 'package.json'), `${JSON.stringify(options.packageJson, null, 2)}\n`)
  }
}

export function brItem(
  id: string,
  extra: { title?: string; status?: string; scope?: string; related?: string; supersededBy?: string; source?: string } = {},
): string {
  const scope = extra.scope ?? 'global'
  const related = extra.related ? `related:\n  - ${extra.related}\n` : ''
  const superseded = extra.supersededBy ? `superseded_by: ${extra.supersededBy}\n` : ''
  return `---
id: ${id}
type: BR
title: ${extra.title ?? id}
status: ${extra.status ?? 'propuesto'}
severity: should
scope: ${scope}
when: Something happens
then: Do the thing
${related}${superseded}source: ${extra.source ?? 'sources/notes.md#L1'}
---

Body of ${id}.
`
}

export function hrItem(
  id: string,
  extra: { command?: string; status?: string; supersededBy?: string; title?: string } = {},
): string {
  const superseded = extra.supersededBy ? `superseded_by: ${extra.supersededBy}\n` : ''
  return `---
id: ${id}
type: HR
title: ${extra.title ?? id}
status: ${extra.status ?? 'propuesto'}
severity: should
scope: global
command: ${extra.command ?? 'npm run typecheck'}
when: merge
${superseded}source: sources/notes.md#L1
---

Quality rule ${id}.
`
}
