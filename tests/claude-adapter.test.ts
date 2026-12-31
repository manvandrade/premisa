import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { stringify, parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { claudeAdapter } from '../src/core/adapters/claude'
import { configuredDestinations, findAdapter } from '../src/core/export-registry'
import { readLock } from '../src/core/export-lock'
import { exportStaleness } from '../src/core/export-staleness'
import { END_MARKER, START_MARKER } from '../src/core/premisa-block'
import { keepsUserFile, renderExportFile, type ExportItem } from '../src/core/render-export'
import { writeExports } from '../src/core/write-exports'
import { configFile } from '../src/core/paths'
import { projectFixture } from './helpers/fixtures'

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-claude-')), 'project')
  cpSync(projectFixture, dir, { recursive: true })
  return dir
}

function enableClaude(root: string): void {
  const file = configFile(root)
  const config = (parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>
  const destinations = (config.destinations ?? {}) as Record<string, boolean>
  writeFileSync(file, stringify({ ...config, destinations: { ...destinations, claude: true } }))
}

const quality: ExportItem = {
  id: 'HR-001',
  type: 'HR',
  status: 'confirmado',
  severity: 'must',
  title: 'Tests en verde',
  source: 'notas.md:1',
  body: '',
  command: 'npm test',
  when: 'merge',
}

const EXPECTED_BLOCK = `${START_MARKER}\n<!-- ítems: ninguno -->\n\n@AGENTS.md\n\n${END_MARKER}\n`

describe('CLAUDE.md adapter', () => {
  it('sits between AGENTS.md and Spec Kit and is off unless config turns it on', () => {
    expect(defaultRegistry.destinations.map((destination) => destination.id)).toEqual(['agents', 'claude', 'grok-build', 'copilot', 'speckit'])
    expect(defaultRegistry.adapters.map((adapter) => adapter.id)).toEqual(['agents', 'claude', 'constitution', 'brief'])
    expect(configuredDestinations({}, defaultRegistry)).toEqual({ agents: true, claude: false, 'grok-build': false, copilot: false, speckit: false })
    expect(configuredDestinations({ destinations: { claude: true } }, defaultRegistry).claude).toBe(true)
  })

  it('holds no items: it only imports AGENTS.md', () => {
    expect(findAdapter(defaultRegistry, 'claude')).toBe(claudeAdapter)
    expect(claudeAdapter.path).toBe('CLAUDE.md')
    for (const type of ['BR', 'AR', 'DT', 'HR'] as const) {
      expect(claudeAdapter.includes({ type, severity: 'must' })).toBe(false)
      expect(claudeAdapter.includes({ type, severity: 'should' })).toBe(false)
    }
  })

  it('creates CLAUDE.md with the @AGENTS.md line inside the markers', () => {
    const rendered = renderExportFile(claudeAdapter, [quality], null, false)
    expect(rendered).toEqual({ ok: true, content: EXPECTED_BLOCK })
  })

  it('never overwrites a CLAUDE.md the user already has', () => {
    const existing = '# Mis notas para Claude\n\nUsa pnpm.\n'
    expect(keepsUserFile(claudeAdapter, existing)).toBe(true)
    expect(renderExportFile(claudeAdapter, [quality], existing, false)).toEqual({ ok: true, content: existing })
  })

  it('updates only its block when CLAUDE.md already has premisa markers', () => {
    const existing = `# Mis notas\n\n${START_MARKER}\nviejo\n${END_MARKER}\n\nMás texto.\n`
    expect(keepsUserFile(claudeAdapter, existing)).toBe(false)
    const rendered = renderExportFile(claudeAdapter, [], existing, false)
    expect(rendered).toEqual({ ok: true, content: `# Mis notas\n\n${EXPECTED_BLOCK}\nMás texto.\n` })
  })

  it('other adapters still append their block to a file without markers', () => {
    const agents = findAdapter(defaultRegistry, 'agents')!
    expect(keepsUserFile(agents, '# Notas\n')).toBe(false)
  })

  it('a kept CLAUDE.md is never stale', () => {
    const existing = '# Mis notas\n'
    const staleness = exportStaleness([{ id: 'HR-001', type: 'HR', status: 'confirmado', severity: 'must' }], { claude: existing }, {
      next: { claude: existing },
    })
    expect(staleness.byDoc.claude).toMatchObject({ generated: true, stale: false })
  })
})

describe('writing CLAUDE.md', () => {
  it('refuses while the destination is off', () => {
    const root = copyProject()
    const file = configFile(root)
    writeFileSync(file, readFileSync(file, 'utf8').replace('claude: true', 'claude: false'))
    const result = writeExports(root, ['claude'], false)
    expect(result).toMatchObject({ ok: false, code: 'destination-disabled', file: 'claude' })
    expect(existsSync(path.join(root, 'CLAUDE.md'))).toBe(false)
  })

  it('writes the file and records it in the lock once enabled', () => {
    const root = copyProject()
    enableClaude(root)
    expect(writeExports(root, ['claude'], false)).toEqual({ ok: true, written: ['claude'] })
    expect(readFileSync(path.join(root, 'CLAUDE.md'), 'utf8')).toBe(EXPECTED_BLOCK)
    expect(readLock(root).files['CLAUDE.md']).toMatchObject({ ids: [] })
  })

  it('leaves an existing CLAUDE.md untouched and out of the lock', () => {
    const root = copyProject()
    enableClaude(root)
    const file = path.join(root, 'CLAUDE.md')
    writeFileSync(file, '# Mis notas\n')
    expect(writeExports(root, ['claude'], false)).toEqual({ ok: true, written: [] })
    expect(readFileSync(file, 'utf8')).toBe('# Mis notas\n')
    expect(readLock(root).files['CLAUDE.md']).toBeUndefined()
  })
})
