import { cpSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { loadConfig } from '../src/core/config'
import { readIdPrefixes } from '../src/core/id-prefixes'
import { presentBoard } from '../src/core/present-board'
import { runCheck } from '../src/core/check'
import { saveSettings } from '../src/core/save-settings'
import { writeItem } from '../src/core/write-item'
import { writeExports } from '../src/core/write-exports'
import { itemsDir } from '../src/core/paths'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-acceptance-')), 'project')
  cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })
  return dir
}

/** Every item file (name and bytes) plus the configured prefixes. */
function idSnapshot(root: string) {
  const items = itemsDir(root)
  const loaded = loadConfig(root)
  return {
    files: Object.fromEntries(readdirSync(items).sort().map((name) => [name, readFileSync(path.join(items, name), 'utf8')])),
    prefixes: readIdPrefixes(loaded.ok ? (loaded.config as Record<string, unknown>) : undefined),
  }
}

describe('acceptance: existing ids and prefixes never change', () => {
  it('after exporting every adapter and saving settings', () => {
    const dir = copyProject()
    const before = idSnapshot(dir)

    // CLAUDE.md is optional: turn it on so every adapter is written.
    expect(
      saveSettings(dir, { name: 'Test Project', language: 'es', layers: ['Frontend', 'API', 'MongoDB'], destinations: { agents: true, claude: true, speckit: true } }),
    ).toEqual({ ok: true })
    expect(writeExports(dir, defaultRegistry.adapters.map((adapter) => adapter.id), false)).toMatchObject({ ok: true })
    expect(writeExports(dir, defaultRegistry.adapters.map((adapter) => adapter.id), true)).toMatchObject({ ok: true })
    expect(
      saveSettings(dir, { name: 'Box Hyrox', language: 'es', layers: ['Frontend', 'API', 'MongoDB'], destinations: { agents: true, speckit: false } }),
    ).toEqual({ ok: true })

    expect(idSnapshot(dir)).toEqual(before)
  })
})

describe('acceptance: an item without severity is treated as should, with a review notice, without breaking loading', () => {
  it('loads, passes check and reaches the board as should with the notice flag', () => {
    const root = copyProject()
    const result = writeItem(root, {
      id: 'BR-009',
      type: 'BR',
      title: 'Máximo dos reservas por día',
      status: 'propuesto',
      when: 'El socio ya tiene dos reservas ese día',
      then: 'Rechazar la reserva',
      source: 'sources/notas-reservas.md#L2',
    })
    expect(result).toMatchObject({ ok: true })

    expect(runCheck(root).issues.some((issue) => issue.file.endsWith('BR-009.md'))).toBe(false)
    const item = presentBoard(root).items.find((entry) => entry.id === 'BR-009')
    expect(item).toMatchObject({ severity: 'should', severityMissing: true })
  })
})
