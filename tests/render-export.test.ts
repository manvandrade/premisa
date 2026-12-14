import path from 'node:path'
import { fileURLToPath } from 'node:url'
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
  type ExportItem,
} from '../src/core/render-export'

function adapter(id: string): ExportAdapter {
  const found = findAdapter(defaultRegistry, id)
  if (!found) throw new Error(`No adapter ${id}`)
  return found
}

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

const items: ExportItem[] = [
  { id: 'AR-002', type: 'AR', status: 'confirmado', severity: 'must', title: 'API primero', layer: 'API', source: 'sources/ar.md#L1', body: '' },
  { id: 'AR-001', type: 'AR', status: 'confirmado', severity: 'must', title: 'Solo presentación', layer: 'Frontend', source: 'sources/ar.md#L2', body: '' },
  { id: 'BR-009', type: 'BR', status: 'propuesto', severity: 'must', title: 'Tarde', then: 'Rechazar', when: 'Llegó tarde', source: 'sources/br.md#L1', body: '' },
  { id: 'HR-001', type: 'HR', status: 'confirmado', severity: 'should', title: 'Lint sin errores', command: 'pnpm lint', when: 'commit', source: 'sources/hr.md#L1', body: '' },
]

function testProjectItems() {
  return loadContext(path.join(fixtures, 'test-project')).items.map((entry) => itemToExport(entry.item, entry.body))
}

function byId(id: string): ExportItem {
  const item = testProjectItems().find((entry) => entry.id === id)
  if (!item) throw new Error(`missing ${id}`)
  return item
}

describe('renderItem', () => {
  it('exports a business rule with when, then, applies_to and body, not a one-line then', () => {
    const lines = renderItem(byId('BR-003'))
    const text = lines.join('\n')
    expect(lines[0]).toBe('### BR-003 Membresía vencida')
    expect(text).toContain('- Si: La membresía del socio está vencida')
    expect(text).toContain('- Entonces: Rechazar la reserva y pedir renovación')
    expect(text).toContain('- Aplica a: DT-001, DT-003')
    expect(text).toContain('- Flujo: reserva')
    expect(text).toContain('- Orden: 1')
    expect(text).toContain('- Relacionados: BR-001, DT-001, DT-003')
    expect(text).toContain('- origen: sources/reglas-box.md#L8')
    expect(text).toContain('Aplica también a reservas hechas desde recepción.')
    expect(text).not.toContain('Membresía vencida: rechazar')
    expect(text).not.toMatch(/^- type:/m)
    expect(text).not.toMatch(/^- status:/m)
  })

  it('exports each data field with its type, and relations with cardinality', () => {
    const socio = renderItem(byId('DT-001')).join('\n')
    expect(socio).toContain('### DT-001 Socio')
    expect(socio).toContain('- id: string')
    expect(socio).toContain('- nombre: string')
    expect(socio).toContain('- email: string')
    expect(socio).toContain('- membresia_vence: fecha')
    expect(socio).toContain('Un socio reserva clases mientras su membresía sigue vigente.')
    expect(socio).not.toContain('Socio: id, nombre, email, membresia_vence')

    const clase = renderItem(byId('DT-002')).join('\n')
    expect(clase).toContain('- id: string — Único')
    expect(clase).toContain('- cupos: entero — Mayor que 0')

    const reserva = renderItem(byId('DT-003')).join('\n')
    expect(reserva).toContain('- socio_id: ref — Apunta a DT-001 Socio')
    expect(reserva).toContain('- Relaciones: DT-001 (1-N), DT-002 (1-N)')
  })

  it('exports architecture body and origin', () => {
    const text = renderItem(byId('AR-001')).join('\n')
    expect(text).toContain('### AR-001 Solo presentación: no aplica reglas de negocio')
    expect(text).toContain('- Capa: Frontend')
    expect(text).toContain('- kind: capa')
    expect(text).toContain('- origen: sources/notas-arquitectura.md#L3')
    expect(text).toContain('El frontend no decide si una reserva es válida.')
    expect(text).not.toContain('Frontend: solo presentación')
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
    const brief = renderExportBlock(adapter('brief'), items, false)
    const constitution = renderExportBlock(adapter('constitution'), items, false)
    const agents = renderExportBlock(adapter('agents'), items, false)

    expect(brief).toContain('## Negocio')
    expect(brief).toContain('## Arquitectura')
    expect(brief).toContain('## Estructuras')
    expect(brief).toContain('### BR-003 Membresía vencida')
    expect(brief).toContain('### DT-002 ')
    expect(brief).not.toContain('### DT-001')
    expect(brief).not.toContain('Cancelación tardía')
    expect(brief).not.toContain('### DT-003')

    expect(constitution).toContain('## Negocio')
    expect(constitution).toContain('## Arquitectura')
    expect(constitution).toContain('## Estructuras')
    expect(constitution).not.toContain('## Calidad')
    expect(constitution).toContain('El frontend no decide si una reserva es válida.')
    expect(constitution).toContain('### DT-001 Socio')
    expect(constitution).not.toContain('### BR-003')

    expect(agents).not.toContain('## Arquitectura')
    expect(agents).toContain('## Calidad')
    expect(agents).toContain('### HR-001 Lint sin errores')
    expect(agents).not.toContain('### BR-003')
    expect(agents).not.toContain('### DT-001')
  })

  it('includes proposed items only when asked', () => {
    const items = testProjectItems()
    const hidden = renderExportBlock(adapter('brief'), items, false)
    const shown = renderExportBlock(adapter('brief'), items, true)
    expect(hidden).not.toContain('Cancelación tardía')
    expect(hidden).not.toContain('### DT-003')
    expect(shown).toContain('### BR-004 Cancelación tardía')
    expect(shown).toContain('### DT-003 Reserva')
    expect(shown).toContain('- Relaciones: DT-001 (1-N), DT-002 (1-N)')
  })
})

describe('renderExportFile', () => {
  it('writes confirmed items inside the markers and keeps text outside them', () => {
    const existing = 'Usa pnpm.\n\n<!-- premisa:start -->\n- viejo\n<!-- premisa:end -->\n'
    const rendered = renderExportFile(adapter('constitution'), items, existing, false)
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
