import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultRegistry } from '../src/core/adapters'
import { BRIEF_LINE } from '../src/core/adapters/agents'
import { adaptersForItem, findAdapter } from '../src/core/export-registry'
import { citedIds } from '../src/core/export-staleness'
import { loadContext } from '../src/core/load-context'
import { itemFile } from '../src/core/paths'
import { itemToExport, renderExportBlock, type ExportItem } from '../src/core/render-export'
import { copyProject, projectFixture } from './helpers/fixtures'

const items: ExportItem[] = loadContext(projectFixture).items.map((entry) => itemToExport(entry.item, entry.body))

function block(id: string, includeProposed = false): string {
  return renderExportBlock(findAdapter(defaultRegistry, id)!, items, includeProposed)
}

describe('severity mapping', () => {
  it('sends only quality rules to AGENTS.md, must and should, plus the line to the brief', () => {
    const agents = block('agents')
    expect(citedIds(agents)).toEqual(['HR-001'])
    expect(agents).toContain(BRIEF_LINE)
    expect(BRIEF_LINE).toBe('Contexto de producto y reglas de negocio: ver `.premisa/brief.md`')
    expect(agents).toContain('## Calidad')
    expect(agents).not.toContain('## Arquitectura')
  })

  it('sends only must items of business, architecture and data to the constitution', () => {
    const constitution = block('constitution')
    expect(citedIds(constitution)).toEqual(['BR-001', 'BR-002', 'AR-001', 'AR-003', 'DT-001'])
    expect(constitution).not.toContain('HR-001')
  })

  it('sends should items to the brief and references the constitution by id', () => {
    const brief = block('brief')
    expect(citedIds(brief)).toEqual(['AR-002'])
    expect(brief).toContain(
      'Obligatorios en `.specify/memory/constitution.md` (no se repiten aquí): BR-001, BR-002, AR-001, AR-003, DT-001.',
    )
    expect(brief).not.toContain('### BR-001')
    expect(brief).not.toContain('### DT-002')
  })

  it('treats an item without severity as should', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'BR-001')
    writeFileSync(file, readFileSync(file, 'utf8').replace(/\nseverity: must\n/, '\n'))
    const loaded = loadContext(dir).items.map((entry) => itemToExport(entry.item, entry.body))
    const noSeverity = loaded.find((item) => item.id === 'BR-001')!
    expect(noSeverity.severity).toBe('should')
    const brief = renderExportBlock(findAdapter(defaultRegistry, 'brief')!, loaded, false)
    const constitution = renderExportBlock(findAdapter(defaultRegistry, 'constitution')!, loaded, false)
    expect(citedIds(brief)).toContain('BR-001')
    expect(citedIds(constitution)).not.toContain('BR-001')
  })

  it('applies the same split to proposed items when they are included', () => {
    expect(citedIds(block('brief', true))).toEqual(['BR-003', 'AR-002', 'DT-002'])
    expect(citedIds(block('agents', true))).toEqual(['HR-001', 'HR-002'])
  })

  it('knows which enabled files each item goes to', () => {
    const paths = (type: ExportItem['type'], severity: 'must' | 'should' | undefined, destinations = { agents: true, speckit: true }) =>
      adaptersForItem(defaultRegistry, destinations, { type, severity }).map((adapter) => adapter.path)
    expect(paths('HR', 'must')).toEqual(['AGENTS.md'])
    expect(paths('HR', 'should')).toEqual(['AGENTS.md'])
    expect(paths('BR', 'must')).toEqual(['.specify/memory/constitution.md'])
    expect(paths('AR', 'should')).toEqual(['.premisa/brief.md'])
    expect(paths('DT', undefined)).toEqual(['.premisa/brief.md'])
    expect(paths('AR', 'must', { agents: true, speckit: false })).toEqual(['.premisa/brief.md'])
    expect(paths('BR', 'should', { agents: true, speckit: false })).toEqual(['.premisa/brief.md'])
  })
})

describe('no duplicated text across generated files', () => {
  const files = Object.fromEntries(defaultRegistry.adapters.map((adapter) => [adapter.id, block(adapter.id, true)]))

  it('cites every item in exactly one file', () => {
    const cited = Object.values(files).flatMap((content) => citedIds(content))
    expect(new Set(cited).size).toBe(cited.length)
    expect([...cited].sort()).toEqual(items.map((item) => item.id).sort())
  })

  it('writes each item text in one file only', () => {
    for (const item of items) {
      const texts = [item.title, item.when, item.then, item.command, item.body].filter((text): text is string => Boolean(text && text.length > 12))
      for (const text of texts) {
        const holders = Object.entries(files).filter(([, content]) => content.includes(text)).map(([id]) => id)
        expect(holders, `${item.id}: ${text}`).toHaveLength(1)
      }
    }
  })
})
