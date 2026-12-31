import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'yaml'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { resolveExportAdapters } from '../src/core/resolve-adapters'
import { hashesWholeFile, readLock } from '../src/core/export-lock'
import { exportStaleness } from '../src/core/export-staleness'
import { extractPremisaBlock } from '../src/core/premisa-block'
import { itemToExport, renderExportFile, type ExportItem } from '../src/core/render-export'
import { deleteOrphanExport, readExportFiles, writeExports } from '../src/core/write-exports'
import { configFile, lockFile } from '../src/core/paths'
import { loadContext } from '../src/core/load-context'
import { copyProject } from './helpers/fixtures'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const demoTemplate = path.join(repo, 'templates', 'demo')

const PATH_FILES = [
  '.cursor/rules/premisa-src-api.mdc',
  '.cursor/rules/premisa-src-tienda.mdc',
  '.cursor/rules/premisa-src-devoluciones.mdc',
  '.github/instructions/premisa-src-api.instructions.md',
  '.github/instructions/premisa-src-tienda.instructions.md',
  '.github/instructions/premisa-src-devoluciones.instructions.md',
] as const

function copyDemo(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-demo-export-')), 'project')
  cpSync(demoTemplate, dir, { recursive: true })
  return dir
}

function setDestinations(root: string, destinations: Record<string, boolean>): void {
  const file = configFile(root)
  const config = (parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>
  writeFileSync(file, stringify({ ...config, destinations: { ...((config.destinations ?? {}) as Record<string, boolean>), ...destinations } }))
}

function enablePathDestinations(root: string, extra: Record<string, boolean> = {}): void {
  setDestinations(root, { 'grok-build': true, copilot: true, ...extra })
}

function exportItems(root: string): ExportItem[] {
  return loadContext(root).items.map((entry) => itemToExport(entry.item, entry.body))
}

function listGenerated(root: string): string[] {
  const files: string[] = []
  const rules = path.join(root, '.cursor', 'rules')
  const instructions = path.join(root, '.github', 'instructions')
  if (existsSync(rules)) files.push(...readdirSync(rules).map((name) => `.cursor/rules/${name}`))
  if (existsSync(path.join(root, '.github', 'copilot-instructions.md'))) files.push('.github/copilot-instructions.md')
  if (existsSync(instructions)) files.push(...readdirSync(instructions).map((name) => `.github/instructions/${name}`))
  return files.sort()
}

describe('path destinations stay off unless chosen', () => {
  it('does not write Grok Build or Copilot files for the demo until those destinations are on', () => {
    const dir = copyDemo()
    expect(writeExports(dir, ['agents'], false)).toMatchObject({ ok: true })
    expect(listGenerated(dir)).toEqual([])
    expect(existsSync(path.join(dir, '.cursor'))).toBe(false)
    expect(existsSync(path.join(dir, '.github'))).toBe(false)
    const lock = readLock(dir)
    expect(Object.keys(lock.files).some((name) => name.startsWith('.cursor/') || name.startsWith('.github/'))).toBe(false)
  })
})

describe('demo path files', () => {
  it('writes exactly the demo path files when grok-build and copilot are on', () => {
    const dir = copyDemo()
    enablePathDestinations(dir)
    expect(writeExports(dir, ['grok-build', 'copilot'], false)).toMatchObject({ ok: true })
    expect(listGenerated(dir)).toEqual([...PATH_FILES].sort())
    expect(existsSync(path.join(dir, '.cursor/rules/premisa.mdc'))).toBe(false)
    expect(existsSync(path.join(dir, '.github/copilot-instructions.md'))).toBe(false)

    const tienda = readFileSync(path.join(dir, '.cursor/rules/premisa-src-tienda.mdc'), 'utf8')
    expect(tienda.startsWith('---\n')).toBe(true)
    expect(tienda).toContain('alwaysApply: false')
    expect(tienda).toContain('globs: src/tienda/**')
    expect(tienda).toContain('### AR-002 ')
    expect(tienda).toContain('### AR-003 ')
    expect(tienda).not.toContain('### BR-002 ')

    const returns = readFileSync(path.join(dir, '.github/instructions/premisa-src-devoluciones.instructions.md'), 'utf8')
    expect(returns.startsWith('---\n')).toBe(true)
    expect(returns).toContain('applyTo: "src/devoluciones/**"')
    expect(returns).toContain('### BR-002 ')
    expect(returns).not.toContain('### BR-003 ')
    expect(returns).not.toContain('### AR-002 ')
  })
})

describe('grok-build and copilot adapters', () => {
  it('registers the destinations between CLAUDE.md and Spec Kit, off by default', () => {
    expect(defaultRegistry.destinations.map((destination) => destination.id)).toEqual([
      'agents',
      'claude',
      'grok-build',
      'copilot',
      'speckit',
    ])
    expect(defaultRegistry.destinations.find((destination) => destination.id === 'grok-build')?.defaultEnabled).toBe(false)
    expect(defaultRegistry.destinations.find((destination) => destination.id === 'copilot')?.defaultEnabled).toBe(false)
  })

  it('writes one file per glob, with frontmatter on the first line', () => {
    const dir = copyProject()
    enablePathDestinations(dir)
    writeExports(dir, ['grok-build', 'copilot'], false)
    const adapters = resolveExportAdapters(defaultRegistry, exportItems(dir), {
      agents: true,
      claude: true,
      'grok-build': true,
      copilot: true,
      speckit: true,
    })
    const paths = adapters.filter((adapter) => adapter.destination === 'grok-build' || adapter.destination === 'copilot').map((adapter) => adapter.path)
    expect(paths.sort()).toEqual([...PATH_FILES].sort())
  })

  it('adds the general files with must and should when agents is off', () => {
    const dir = copyProject()
    enablePathDestinations(dir, { agents: false, speckit: false, claude: false })
    expect(writeExports(dir, ['grok-build', 'copilot'], true)).toMatchObject({ ok: true })

    const general = readFileSync(path.join(dir, '.cursor/rules/premisa.mdc'), 'utf8')
    expect(general.startsWith('---\n')).toBe(true)
    expect(general).toContain('alwaysApply: true')
    expect(general).toContain('### HR-001 ')
    expect(general).toContain('### DT-001 ')
    expect(general).not.toContain('### BR-001 ')
    expect(general.indexOf('Obligatoria')).toBeLessThan(general.indexOf('Recomendada'))
    expect(general).not.toContain('### AR-002 ')

    const copilot = readFileSync(path.join(dir, '.github/copilot-instructions.md'), 'utf8')
    expect(copilot).toContain('<!-- premisa:start -->')
    expect(copilot).toContain('### HR-001 ')
    expect(copilot).toContain('### DT-001 ')
    expect(copilot).not.toContain('### BR-001 ')
  })

  it('does not write the general files when agents is on', () => {
    const dir = copyProject()
    enablePathDestinations(dir, { agents: true })
    writeExports(dir, ['grok-build', 'copilot'], false)
    expect(existsSync(path.join(dir, '.cursor/rules/premisa.mdc'))).toBe(false)
    expect(existsSync(path.join(dir, '.github/copilot-instructions.md'))).toBe(false)
    expect(existsSync(path.join(dir, '.cursor/rules/premisa-src-tienda.mdc'))).toBe(true)
  })

  it('writes generated labels in the project language', () => {
    const dir = copyProject()
    enablePathDestinations(dir, { agents: false })
    const file = configFile(dir)
    writeFileSync(file, readFileSync(file, 'utf8').replace('language: es', 'language: en'))
    writeExports(dir, ['grok-build'], false)
    const general = readFileSync(path.join(dir, '.cursor/rules/premisa.mdc'), 'utf8')
    expect(general).toContain('Required')
    expect(general).not.toContain('Obligatoria')
  })

  it('keeps text outside the premisa block in copilot-instructions.md', () => {
    const dir = copyProject()
    enablePathDestinations(dir, { agents: false })
    mkdirSync(path.join(dir, '.github'), { recursive: true })
    writeFileSync(path.join(dir, '.github/copilot-instructions.md'), 'Notas del equipo\n\n<!-- premisa:start -->\nviejo\n<!-- premisa:end -->\nMás notas\n')
    writeExports(dir, ['copilot'], false)
    const content = readFileSync(path.join(dir, '.github/copilot-instructions.md'), 'utf8')
    expect(content.startsWith('Notas del equipo\n')).toBe(true)
    expect(content.endsWith('Más notas\n')).toBe(true)
    expect(content).toContain('### DT-001 ')
    expect(content).not.toContain('\nviejo\n')
  })
})

describe('path file lock and edits', () => {
  it('hashes the whole owned file, including frontmatter', () => {
    const dir = copyDemo()
    enablePathDestinations(dir)
    writeExports(dir, ['grok-build'], false)
    const relative = '.cursor/rules/premisa-src-tienda.mdc'
    const content = readFileSync(path.join(dir, relative), 'utf8')
    expect(hashesWholeFile(relative)).toBe(true)
    expect(readLock(dir).files[relative]?.sha256).toBe(createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex'))
    expect(extractPremisaBlock(content)).not.toBeNull()
  })

  it('detects a hand edit of globs in an owned file', () => {
    const dir = copyDemo()
    enablePathDestinations(dir)
    writeExports(dir, ['grok-build'], false)
    const file = path.join(dir, '.cursor/rules/premisa-src-tienda.mdc')
    writeFileSync(file, readFileSync(file, 'utf8').replace('globs: src/tienda/**', 'globs: src/otra/**'))
    const items = exportItems(dir)
    const files = readExportFiles(dir)
    const adapters = resolveExportAdapters(defaultRegistry, items, {
      agents: true,
      claude: true,
      'grok-build': true,
      copilot: false,
      speckit: true,
    })
    const adapter = adapters.find((entry) => entry.path === '.cursor/rules/premisa-src-tienda.mdc')!
    const rendered = renderExportFile(adapter, items, files[adapter.id] ?? null, false, { language: 'es', agents: true, speckit: true })
    expect(rendered.ok).toBe(true)
    if (!rendered.ok) return
    const staleness = exportStaleness(
      items.map((item) => ({ id: item.id, type: item.type, status: item.status, severity: item.severity, supersededBy: item.supersededBy, scope: item.scope })),
      files,
      {
        registry: { destinations: defaultRegistry.destinations, adapters },
        next: { [adapter.id]: rendered.content },
        edited: { [adapter.id]: true },
        context: { agents: true, speckit: true, language: 'es' },
      },
    )
    expect(staleness.byDoc[adapter.id]?.stale).toBe(true)
    expect(staleness.byDoc[adapter.id]?.edited).toBe(true)
  })

  it('still hashes only the block of copilot-instructions.md', () => {
    const dir = copyProject()
    enablePathDestinations(dir, { agents: false })
    writeExports(dir, ['copilot'], false)
    const relative = '.github/copilot-instructions.md'
    const content = readFileSync(path.join(dir, relative), 'utf8')
    const block = extractPremisaBlock(content)!
    expect(hashesWholeFile(relative)).toBe(false)
    expect(readLock(dir).files[relative]?.sha256).toBe(createHash('sha256').update(block).digest('hex'))
  })
})

describe('orphan path files', () => {
  it('shows a leftover file after a glob disappears and does not delete it on generate', () => {
    const dir = copyDemo()
    enablePathDestinations(dir)
    writeExports(dir, ['grok-build', 'copilot'], false)
    const leftover = path.join(dir, '.cursor/rules/premisa-src-tienda.mdc')
    expect(existsSync(leftover)).toBe(true)

    for (const id of ['AR-002', 'AR-003']) {
      const file = path.join(dir, '.premisa', 'items', `${id}.md`)
      writeFileSync(file, readFileSync(file, 'utf8').replace(/scope:\n  - src\/tienda\/\*\*\n/, 'scope: global\n'))
    }

    writeExports(dir, ['grok-build', 'copilot'], false)
    expect(existsSync(leftover)).toBe(true)
    expect(readLock(dir).files['.cursor/rules/premisa-src-tienda.mdc']).toBeDefined()

    const files = readExportFiles(dir)
    expect(Object.values(files).some((content) => content !== null && content.includes('src/tienda/**'))).toBe(true)
  })

  it('deletes a leftover only with confirmation and only when it is in the lock', () => {
    const dir = copyDemo()
    enablePathDestinations(dir)
    writeExports(dir, ['grok-build'], false)
    for (const id of ['AR-002', 'AR-003']) {
      const file = path.join(dir, '.premisa', 'items', `${id}.md`)
      writeFileSync(file, readFileSync(file, 'utf8').replace(/scope:\n  - src\/tienda\/\*\*\n/, 'scope: global\n'))
    }
    const leftover = '.cursor/rules/premisa-src-tienda.mdc'
    expect(deleteOrphanExport(dir, leftover, { confirm: false })).toMatchObject({ ok: false })
    expect(existsSync(path.join(dir, leftover))).toBe(true)

    const unlocked = path.join(dir, '.cursor/rules/premisa-manual.mdc')
    writeFileSync(unlocked, '---\nalwaysApply: true\n---\nmanual\n')
    expect(deleteOrphanExport(dir, '.cursor/rules/premisa-manual.mdc', { confirm: true })).toMatchObject({ ok: false })
    expect(existsSync(unlocked)).toBe(true)

    expect(deleteOrphanExport(dir, leftover, { confirm: true })).toEqual({ ok: true, deleted: leftover })
    expect(existsSync(path.join(dir, leftover))).toBe(false)
    expect(readLock(dir).files[leftover]).toBeUndefined()
    expect(existsSync(lockFile(dir))).toBe(true)
  })
})

describe('existing destinations stay byte-identical', () => {
  it('writes the same AGENTS.md, CLAUDE.md, constitution and brief with the new destinations off', () => {
    const before = copyProject()
    const after = copyProject()
    expect(writeExports(before, ['agents', 'claude', 'constitution', 'brief'], false)).toMatchObject({ ok: true })
    enablePathDestinations(after, { 'grok-build': false, copilot: false })
    expect(writeExports(after, ['agents', 'claude', 'constitution', 'brief'], false)).toMatchObject({ ok: true })
    for (const relative of ['AGENTS.md', 'CLAUDE.md', '.specify/memory/constitution.md', '.premisa/brief.md']) {
      expect(readFileSync(path.join(after, relative))).toEqual(readFileSync(path.join(before, relative)))
    }
  })
})
