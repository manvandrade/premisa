import { describe, expect, it } from 'vitest'
import { diffCounts, diffLines } from '../src/core/diff-lines'
import { renderExportFile, type ExportItem } from '../src/core/render-export'

const items: ExportItem[] = [
  { id: 'AR-002', type: 'AR', status: 'confirmado', title: 'API primero', layer: 'API' },
  { id: 'AR-001', type: 'AR', status: 'confirmado', title: 'Solo presentación', layer: 'Frontend' },
  { id: 'BR-009', type: 'BR', status: 'propuesto', title: 'Tarde', then: 'Rechazar' },
  { id: 'HR-001', type: 'HR', status: 'confirmado', title: 'Lint sin errores', command: 'pnpm lint', when: 'commit' },
]

describe('renderExportFile', () => {
  it('writes confirmed items inside the markers and keeps text outside them', () => {
    const existing = 'Usa pnpm.\n\n<!-- premisa:start -->\n- viejo\n<!-- premisa:end -->\n'
    const rendered = renderExportFile('agents', items, existing, false)
    expect(rendered.ok).toBe(true)
    if (!rendered.ok) return
    expect(rendered.content.startsWith('Usa pnpm.\n')).toBe(true)
    expect(rendered.content).toContain('- [AR-001] Frontend: solo presentación.')
    expect(rendered.content.indexOf('AR-001')).toBeLessThan(rendered.content.indexOf('AR-002'))
    expect(rendered.content).toContain('- [HR-001] Antes de cada commit: `pnpm lint`. Lint sin errores.')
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
