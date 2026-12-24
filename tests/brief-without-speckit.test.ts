import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { BRIEF_LINE, CONSTITUTION_LINE, RECOMMENDED_BRIEF_LINE } from '../src/core/adapters/agents'
import { CONSTITUTION_BRIEF_LINE } from '../src/core/adapters/spec-kit'
import { enabledAdapters, findAdapter } from '../src/core/export-registry'
import { citedIds, exportStaleness } from '../src/core/export-staleness'
import { presentBoard } from '../src/core/present-board'
import { itemToExport, renderExportBlock, renderExportFile } from '../src/core/render-export'
import { writeExports } from '../src/core/write-exports'
import { briefFile, configFile, itemFile } from '../src/core/paths'
import { copyProject } from './helpers/fixtures'
import { loadContext } from '../src/core/load-context'

function disableSpecKit(dir: string): void {
  const file = configFile(dir)
  writeFileSync(file, readFileSync(file, 'utf8').replace('speckit: true', 'speckit: false'))
}

function itemsOf(dir: string) {
  return loadContext(dir).items.map((entry) => itemToExport(entry.item, entry.body))
}

describe('brief without Spec Kit', () => {
  it('keeps the brief writable when agents is on and speckit is off', () => {
    expect(enabledAdapters(defaultRegistry, { agents: true, claude: false, speckit: false }).map((adapter) => adapter.id)).toEqual([
      'agents',
      'brief',
    ])
    expect(enabledAdapters(defaultRegistry, { agents: true, claude: true, speckit: true }).map((adapter) => adapter.id)).toEqual([
      'agents',
      'claude',
      'constitution',
      'brief',
    ])
  })

  it('writes AGENTS.md and the brief with confirmed BR, AR and DT when speckit is off', () => {
    const dir = copyProject()
    disableSpecKit(dir)

    expect(writeExports(dir, ['agents'], false)).toEqual({ ok: true, written: ['agents', 'brief'] })

    const agents = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')
    const brief = readFileSync(briefFile(dir), 'utf8')
    expect(agents).toContain(BRIEF_LINE)
    expect(agents).not.toContain(CONSTITUTION_LINE)
    expect(agents).not.toContain(RECOMMENDED_BRIEF_LINE)
    expect(existsSync(briefFile(dir))).toBe(true)
    expect(existsSync(path.join(dir, '.specify', 'memory', 'constitution.md'))).toBe(false)

    // Without a constitution, must items live in the brief with the should items.
    expect(citedIds(brief).sort()).toEqual(['AR-001', 'AR-002', 'AR-003', 'BR-001', 'BR-002', 'DT-001'])
    expect(brief).toContain('### BR-001 Fuera de plazo no hay devolución')
    expect(brief).toContain('### AR-001 La API decide y registra la devolución')
    expect(brief).toContain('### DT-001 Pedido')
    expect(brief).toContain('- Severidad: Obligatoria')
    expect(brief).toContain('- Severidad: Recomendada')
    expect(brief).not.toContain('.specify/memory/constitution.md')
    expect(brief).not.toContain('### BR-003')
    expect(brief).not.toContain('HR-001')
    expect(agents).not.toContain('### BR-001')
  })

  it('lets an explicit brief export run while Spec Kit stays off', () => {
    const dir = copyProject()
    disableSpecKit(dir)
    expect(writeExports(dir, ['brief'], false)).toEqual({ ok: true, written: ['brief'] })
    expect(readFileSync(briefFile(dir), 'utf8')).toContain('### BR-001 ')
    expect(writeExports(dir, ['constitution'], false)).toMatchObject({ ok: false, code: 'destination-disabled', file: 'constitution' })
    expect(existsSync(path.join(dir, '.specify', 'memory', 'constitution.md'))).toBe(false)
  })

  it('omits the brief pointer when there is no confirmed BR, AR or DT and Spec Kit is off', () => {
    const dir = copyProject()
    disableSpecKit(dir)
    for (const id of ['BR-001', 'BR-002', 'BR-003', 'AR-001', 'AR-002', 'AR-003', 'DT-001', 'DT-002']) {
      writeFileSync(itemFile(dir, id), readFileSync(itemFile(dir, id), 'utf8').replace('status: confirmado', 'status: propuesto'))
    }

    expect(writeExports(dir, ['agents'], false)).toEqual({ ok: true, written: ['agents'] })
    const agents = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')
    expect(agents).not.toContain(BRIEF_LINE)
    expect(agents).not.toContain('.premisa/brief.md')
    expect(existsSync(briefFile(dir))).toBe(false)
  })

  it('points AGENTS.md at the constitution and the brief, and keeps must text out of the brief, when Spec Kit is on', () => {
    const dir = copyProject()
    expect(writeExports(dir, ['agents', 'constitution', 'brief'], false)).toEqual({
      ok: true,
      written: ['agents', 'constitution', 'brief'],
    })

    const agents = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')
    const constitution = readFileSync(path.join(dir, '.specify', 'memory', 'constitution.md'), 'utf8')
    const brief = readFileSync(briefFile(dir), 'utf8')
    expect(agents).toContain(CONSTITUTION_LINE)
    expect(agents).toContain(RECOMMENDED_BRIEF_LINE)
    expect(agents).not.toContain(BRIEF_LINE)
    expect(citedIds(constitution)).toEqual(['BR-001', 'BR-002', 'AR-001', 'AR-003', 'DT-001'])
    expect(constitution).toContain(CONSTITUTION_BRIEF_LINE)
    expect(citedIds(brief)).toEqual(['AR-002'])
    expect(brief).not.toContain('### BR-001')
    expect(brief).not.toContain('Obligatorios en `.specify/memory/constitution.md`')
  })

  it('renders the brief preview and staleness with Spec Kit off', () => {
    const dir = copyProject()
    disableSpecKit(dir)
    const items = itemsOf(dir)
    const context = { speckit: false }
    const briefAdapter = findAdapter(defaultRegistry, 'brief')!
    const rendered = renderExportFile(briefAdapter, items, null, false, context)
    expect(rendered.ok).toBe(true)
    if (!rendered.ok) return
    expect(citedIds(rendered.content).sort()).toEqual(['AR-001', 'AR-002', 'AR-003', 'BR-001', 'BR-002', 'DT-001'])

    writeExports(dir, ['agents'], false)
    const board = presentBoard(dir)
    expect(board.destinations.speckit).toBe(false)
    expect(board.exports.byDoc.brief?.generated).toBe(true)
    expect(board.exports.byDoc.brief?.stale).toBe(false)
    expect(board.exports.byDoc.constitution?.generated).toBe(false)
    expect(board.exports.stale).toBe(false)

    writeFileSync(briefFile(dir), readFileSync(briefFile(dir), 'utf8').replace('## Negocio', '## Negocio (viejo)'))
    expect(presentBoard(dir).exports.byDoc.brief?.stale).toBe(true)
    expect(presentBoard(dir).exports.stale).toBe(true)

    const stale = exportStaleness(
      items.map((item) => ({ id: item.id, type: item.type, status: item.status, severity: item.severity })),
      { brief: rendered.content, agents: null, constitution: null, claude: null },
      { enabled: ['agents', 'brief'], context },
    )
    expect(stale.byDoc.brief?.leaving).toEqual([])
    expect(stale.byDoc.brief?.entering).toEqual([])
  })

  it('puts must architecture in the brief when Spec Kit is off', () => {
    const items = itemsOf(copyProject())
    const brief = renderExportBlock(findAdapter(defaultRegistry, 'brief')!, items, false, { speckit: false })
    expect(citedIds(brief)).toContain('AR-001')
    expect(brief).not.toContain('## Constitution')
  })
})
