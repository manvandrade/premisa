// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { ItemScreen } from '../src/ui/components/screens'
import { LanguageProvider } from '../src/ui/lib/language'
import type { BoardData, BoardItem } from '../src/ui/lib/types'

afterEach(() => {
  cleanup()
})

const hrDocument = `---
id: HR-001
type: HR
title: Los tests pasan antes de integrar
status: propuesto
severity: must
command: npm test
when: tarea
source: sources/notas-devoluciones.md#L27
---

Un cambio no se integra si los tests fallan.
`

const brDocument = `---
id: BR-001
type: BR
title: Fuera de plazo no hay devolución
status: propuesto
when: commit
then: Rechazar la devolución
source: sources/notas-devoluciones.md#L8
---

El plazo se cuenta desde la fecha de entrega.
status: propuesto
`

function item(partial: BoardItem): BoardItem {
  return partial
}

function board(items: BoardItem[]): BoardData {
  return {
    project: 'box-hyrox',
    layers: ['API'],
    items,
    issues: [],
    summary: {
      byType: { BR: items.filter((entry) => entry.type === 'BR').length, AR: 0, DT: 0, HR: items.filter((entry) => entry.type === 'HR').length },
      byStatus: { propuesto: items.length, confirmado: 0 },
    },
  }
}

function setup(language: 'es' | 'en', current: BoardItem) {
  render(
    <LanguageProvider language={language}>
      <ItemScreen
        data={board([current])}
        id={current.id}
        pendingId={null}
        editing={false}
        onBack={() => undefined}
        onEdit={() => undefined}
        onEdited={() => undefined}
        onReview={() => undefined}
        onOpenType={() => undefined}
        onOpenItem={() => undefined}
        onSendBack={async () => true}
      />
    </LanguageProvider>,
  )
  return { user: userEvent.setup() }
}

const hrItem = item({
  id: 'HR-001',
  type: 'HR',
  title: 'Los tests pasan antes de integrar',
  status: 'propuesto',
  severity: 'must',
  source: 'sources/notas-devoluciones.md#L27',
  modifiedAt: '2026-12-01T00:00:00.000Z',
  traced: true,
  command: 'npm test',
  when: 'tarea',
  document: hrDocument,
})

const brItem = item({
  id: 'BR-001',
  type: 'BR',
  title: 'Fuera de plazo no hay devolución',
  status: 'propuesto',
  source: 'sources/notas-devoluciones.md#L8',
  modifiedAt: '2026-12-01T00:00:00.000Z',
  traced: true,
  when: 'commit',
  then: 'Rechazar la devolución',
  document: brDocument,
})

describe('ItemScreen file view', () => {
  it('shows translated HR frontmatter in English and copies the original YAML', async () => {
    const { user } = setup('en', hrItem)
    const pre = document.querySelector('pre')
    expect(pre?.textContent).toContain('status: to review')
    expect(pre?.textContent).toContain('when: task')
    expect(pre?.textContent).not.toMatch(/^status: propuesto$/m)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await navigator.clipboard.readText()).toBe(hrDocument)
  })

  it('shows translated HR frontmatter in Spanish', () => {
    setup('es', hrItem)
    const pre = document.querySelector('pre')
    expect(pre?.textContent).toContain('status: por revisar')
    expect(pre?.textContent).not.toContain('status: to review')
    expect(pre?.textContent).not.toMatch(/^status: propuesto$/m)
  })

  it('leaves a BR when untouched in the English file view', () => {
    setup('en', brItem)
    const pre = document.querySelector('pre')
    expect(pre?.textContent).toContain('status: to review')
    expect(pre?.textContent).toContain('when: commit')
    expect(pre?.textContent).toContain('El plazo se cuenta desde la fecha de entrega.\nstatus: propuesto')
  })
})
