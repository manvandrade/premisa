import { describe, expect, it } from 'vitest'
import { diffCounts, diffLines } from '../src/core/diff-lines'
import { loadContext } from '../src/core/load-context'
import { defaultRegistry } from '../src/core/adapters'
import { findAdapter, type ExportAdapter } from '../src/core/export-registry'
import {
  itemToExport,
  renderExportBlock,
  renderExportFile,
  renderItem,
  specKitOn,
  type ExportItem,
} from '../src/core/render-export'
import { projectFixture } from './helpers/fixtures'

function adapter(id: string): ExportAdapter {
  const found = findAdapter(defaultRegistry, id)
  if (!found) throw new Error(`No adapter ${id}`)
  return found
}

const items: ExportItem[] = [
  { id: 'AR-002', type: 'AR', status: 'confirmado', severity: 'must', title: 'API primero', layer: 'API', source: 'sources/ar.md#L1', body: '' },
  { id: 'AR-001', type: 'AR', status: 'confirmado', severity: 'must', title: 'Solo presentación', layer: 'Frontend', source: 'sources/ar.md#L2', body: '' },
  { id: 'BR-009', type: 'BR', status: 'propuesto', severity: 'must', title: 'Tarde', then: 'Rechazar', when: 'Llegó tarde', source: 'sources/br.md#L1', body: '' },
  { id: 'HR-001', type: 'HR', status: 'confirmado', severity: 'should', title: 'Lint sin errores', command: 'pnpm lint', when: 'commit', source: 'sources/hr.md#L1', body: '' },
]

function testProjectItems() {
  return loadContext(projectFixture).items.map((entry) => itemToExport(entry.item, entry.body))
}

function byId(id: string): ExportItem {
  const item = testProjectItems().find((entry) => entry.id === id)
  if (!item) throw new Error(`missing ${id}`)
  return item
}

describe('renderItem', () => {
  it('exports a business rule with when, then, applies_to and body, not a one-line then', () => {
    const lines = renderItem(byId('BR-001'))
    const text = lines.join('\n')
    expect(lines[0]).toBe('### BR-001 Fuera de plazo no hay devolución')
    expect(text).toContain('- Severidad: Obligatoria')
    expect(text).toContain('- Si: Pasaron más de 30 días desde la entrega')
    expect(text).toContain('- Entonces: Rechazar la devolución')
    expect(text).toContain('- Aplica a: POST /devoluciones')
    expect(text).toContain('- Flujo: devolución')
    expect(text).toContain('- Orden: 1')
    expect(text).toContain('- Relacionados: DT-001')
    expect(text).toContain('- origen: sources/notas-devoluciones.md#L8')
    expect(text).toContain('El plazo se cuenta desde la fecha de entrega del pedido.')
    expect(text).not.toContain('Fuera de plazo: rechazar')
    expect(text).not.toMatch(/^- type:/m)
    expect(text).not.toMatch(/^- status:/m)
  })

  it('exports each data field with its type, and relations with cardinality', () => {
    const order = renderItem(byId('DT-001')).join('\n')
    expect(order).toContain('### DT-001 Pedido')
    expect(order).toContain('  - id: string')
    expect(order).toContain('  - entregado_en: fecha')
    expect(order).toContain('  - estado: enum — pendiente, entregado o cerrado')
    expect(order).toContain('- Relaciones: DT-002 (1-N)')
    expect(order).toContain('Un pedido puede originar varias devoluciones.')
    expect(order).not.toContain('Pedido: id, entregado_en, estado')

    const returnItem = renderItem(byId('DT-002')).join('\n')
    expect(returnItem).toContain('  - motivo: enum — defecto, arrepentimiento o error de envío')
    expect(returnItem).toContain('  - estado: enum — solicitada, aceptada o rechazada')
    expect(returnItem).toContain('- Relacionados: DT-001')
  })

  it('exports architecture body and origin', () => {
    const text = renderItem(byId('AR-001')).join('\n')
    expect(text).toContain('### AR-001 La API decide y registra la devolución')
    expect(text).toContain('- Capa: API')
    expect(text).toContain('- kind: capa')
    expect(text).toContain('- origen: sources/notas-devoluciones.md#L15')
    expect(text).toContain('La API aplica el plazo, el estado del artículo y el motivo, y guarda el resultado.')
    expect(text).not.toContain('API: solo registra')
  })
})

describe('specKitOn', () => {
  it('is on only when the export context says speckit: true', () => {
    expect(specKitOn()).toBe(false)
    expect(specKitOn({})).toBe(false)
    expect(specKitOn({ speckit: false })).toBe(false)
    expect(specKitOn({ speckit: true })).toBe(true)
  })
})

describe('renderExportBlock', () => {
  it('keeps brief, constitution and agents on the same routes and sections', () => {
    expect(Object.fromEntries(defaultRegistry.adapters.map((entry) => [entry.id, entry.path]))).toEqual({
      constitution: '.specify/memory/constitution.md',
      brief: '.premisa/brief.md',
      agents: 'AGENTS.md',
      claude: 'CLAUDE.md',
    })
    const items = testProjectItems()
    const brief = renderExportBlock(adapter('brief'), items, false, { speckit: true })
    const constitution = renderExportBlock(adapter('constitution'), items, false, { speckit: true })
    const agents = renderExportBlock(adapter('agents'), items, false, { speckit: true })

    expect(brief).toContain('## Arquitectura')
    expect(brief).toContain('### AR-002 La tienda solo muestra el estado')
    expect(brief).toContain('- Severidad: Recomendada')
    expect(brief).not.toContain('## Negocio')
    expect(brief).not.toContain('### BR-001')
    expect(brief).not.toContain('### DT-001')
    expect(brief).not.toContain('### BR-003')
    expect(brief).not.toContain('### DT-002')

    expect(constitution).toContain('## Negocio')
    expect(constitution).toContain('## Arquitectura')
    expect(constitution).toContain('## Estructuras')
    expect(constitution).not.toContain('## Calidad')
    expect(constitution).toContain('La API aplica el plazo, el estado del artículo y el motivo, y guarda el resultado.')
    expect(constitution).toContain('### DT-001 Pedido')
    expect(constitution).toContain('### BR-001 Fuera de plazo no hay devolución')
    expect(constitution).not.toContain('### AR-002')
    expect(constitution).not.toContain('### BR-003')

    expect(agents).not.toContain('## Arquitectura')
    expect(agents).toContain('## Calidad')
    expect(agents).toContain('### HR-001 Los tests pasan antes de integrar')
    expect(agents).not.toContain('### HR-002')
    expect(agents).not.toContain('### BR-001')
    expect(agents).not.toContain('### DT-001')
  })

  it('includes proposed items only when asked', () => {
    const items = testProjectItems()
    const hidden = renderExportBlock(adapter('brief'), items, false, { speckit: true })
    const shown = renderExportBlock(adapter('brief'), items, true, { speckit: true })
    const agents = renderExportBlock(adapter('agents'), items, true, { speckit: true })
    expect(hidden).not.toContain('### BR-003')
    expect(hidden).not.toContain('### DT-002')
    expect(shown).toContain('### BR-003 Un defecto se cambia o se reembolsa')
    expect(shown).toContain('### DT-002 Devolución')
    expect(shown).not.toContain('### BR-001')
    expect(shown).toContain('  - motivo: enum — defecto, arrepentimiento o error de envío')
    expect(agents).toContain('### HR-002 El typecheck pasa antes de mergear')
  })
})

describe('renderExportFile', () => {
  it('writes confirmed items inside the markers and keeps text outside them', () => {
    const existing = 'Usa pnpm.\n\n<!-- premisa:start -->\n- viejo\n<!-- premisa:end -->\n'
    const rendered = renderExportFile(adapter('constitution'), items, existing, false, { speckit: true })
    expect(rendered.ok).toBe(true)
    if (!rendered.ok) return
    expect(rendered.content.startsWith('Usa pnpm.\n')).toBe(true)
    expect(rendered.content).toContain('### AR-001 Solo presentación')
    expect(rendered.content).toContain('- Capa: Frontend')
    expect(rendered.content.indexOf('AR-001')).toBeLessThan(rendered.content.indexOf('AR-002'))
    expect(rendered.content).not.toContain('HR-001')
    expect(rendered.content).not.toContain('viejo')
    expect(rendered.content).not.toContain('BR-009')
  })

  it('diffs the next file against the current one', () => {
    const lines = diffLines('mismo\nviejo\n', 'mismo\nnuevo\n')
    expect(lines).toEqual([
      { kind: 'same', text: 'mismo' },
      { kind: 'del', text: 'viejo' },
      { kind: 'add', text: 'nuevo' },
    ])
    expect(diffCounts(lines)).toEqual({ added: 1, removed: 1 })
  })
})
