import { describe, expect, it } from 'vitest'
import { presentItemDocument } from '../src/ui/lib/present-document'

const hrDocument = `---
id: HR-001
type: HR
title: Los tests pasan antes de integrar
status: propuesto
severity: must
scope: global
command: npm test
when: tarea
source: sources/notas-devoluciones.md#L27
---

Un cambio no se integra si los tests fallan.
status: propuesto
when: tarea
`

const brDocument = `---
id: BR-001
type: BR
title: Fuera de plazo no hay devolución
status: propuesto
severity: should
when: commit
then: Rechazar la devolución
source: sources/notas-devoluciones.md#L8
---

El plazo se cuenta desde la fecha de entrega.
when: commit
status: propuesto
`

const arDocument = `---
id: AR-001
type: AR
title: La API decide
status: confirmado
kind: capa
stance: usar
severity: must
source: sources/notas-devoluciones.md#L15
---

La API aplica el plazo.
`

function frontmatterOf(document: string): string {
  const match = /^---\n([\s\S]*?)\n---/.exec(document)
  return match?.[1] ?? ''
}

describe('presentItemDocument', () => {
  it('translates HR frontmatter values for the English UI and leaves the body intact', () => {
    const shown = presentItemDocument(hrDocument, 'en', 'HR')
    const frontmatter = frontmatterOf(shown)
    expect(frontmatter).toContain('status: to review')
    expect(frontmatter).toContain('severity: Required')
    expect(frontmatter).toContain('when: task')
    expect(frontmatter).not.toContain('status: propuesto')
    expect(shown).toContain('Un cambio no se integra si los tests fallan.\nstatus: propuesto\nwhen: tarea')
  })

  it('translates HR frontmatter values for the Spanish UI', () => {
    const shown = presentItemDocument(hrDocument, 'es', 'HR')
    const frontmatter = frontmatterOf(shown)
    expect(frontmatter).toContain('status: por revisar')
    expect(frontmatter).toContain('severity: Obligatoria')
    expect(frontmatter).toContain('when: tarea')
    expect(frontmatter).not.toContain('status: propuesto')
    expect(shown).toContain('Un cambio no se integra si los tests fallan.\nstatus: propuesto\nwhen: tarea')
  })

  it('does not translate a BR when, even when the free text matches an HR moment', () => {
    const shown = presentItemDocument(brDocument, 'en', 'BR')
    expect(shown).toContain('status: to review')
    expect(shown).toContain('when: commit')
    expect(shown).not.toMatch(/^when: task$/m)
    expect(shown).toContain('El plazo se cuenta desde la fecha de entrega.\nwhen: commit\nstatus: propuesto')
  })

  it('translates AR kind and stance inside the frontmatter only', () => {
    const shown = presentItemDocument(arDocument, 'en', 'AR')
    expect(shown).toContain('status: confirmed')
    expect(shown).toContain('kind: layer')
    expect(shown).toContain('stance: use')
    expect(shown).toContain('severity: Required')
    expect(shown).toContain('La API aplica el plazo.')
  })

  it('returns the original text when there is no frontmatter block', () => {
    const raw = 'status: propuesto\nwhen: tarea\n'
    expect(presentItemDocument(raw, 'en', 'HR')).toBe(raw)
  })
})
