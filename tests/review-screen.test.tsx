// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReviewScreen } from '../src/ui/components/screens'
import type { BoardData, BoardItem } from '../src/ui/lib/types'

const originalScrollIntoView = HTMLElement.prototype.scrollIntoView
const originalScrollTo = window.scrollTo

afterEach(() => {
  cleanup()
  HTMLElement.prototype.scrollIntoView = originalScrollIntoView
  window.scrollTo = originalScrollTo
})

function item(id: string, title: string, source: string, extra: Partial<BoardItem> = {}): BoardItem {
  return {
    id,
    type: id.slice(0, 2) as BoardItem['type'],
    title,
    status: 'propuesto',
    source,
    modifiedAt: '2026-12-01T00:00:00.000Z',
    traced: true,
    ...extra,
  }
}

const data: BoardData = {
  project: 'box-hyrox',
  layers: ['Frontend', 'API', 'MongoDB'],
  items: [
    item('AR-005', 'Solo es consumido por la API', 'sources/notas-reservas.md#L44', { layer: 'API', kind: 'capa', stance: 'usar' }),
    item('AR-006', 'Solo habla con MongoDB', 'sources/notas-reservas.md#L44'),
    item('AR-001', 'Capas', 'sources/notas-reservas.md#L10', { status: 'confirmado' }),
    item('HR-001', 'Type checking estricto', 'sources/notas-reservas.md#L180', { command: 'npm run typecheck', when: 'commit' }),
  ],
  issues: [],
  summary: { byType: { BR: 0, AR: 3, DT: 0, HR: 1 }, byStatus: { propuesto: 3, confirmado: 1 } },
}

function setup() {
  const onConfirm = vi.fn(async () => true)
  const onDiscard = vi.fn(async () => true)
  const onEdit = vi.fn()
  function Harness() {
    const [selectedId, setSelectedId] = useState<string | null>(null)
    return (
      <ReviewScreen
        data={data}
        selectedId={selectedId}
        pendingId={null}
        confirmError={null}
        reviewed={0}
        onSelect={setSelectedId}
        onOpenItem={() => undefined}
        onConfirm={onConfirm}
        onDiscard={onDiscard}
        onEdit={onEdit}
      />
    )
  }
  render(<Harness />)
  return { user: userEvent.setup(), onConfirm, onDiscard, onEdit }
}

const heading = () => screen.getByRole('heading', { level: 2 }).textContent

describe('ReviewScreen keyboard', () => {
  it('moves with J and K', async () => {
    const { user } = setup()
    expect(heading()).toBe('Solo es consumido por la API')
    await user.keyboard('j')
    expect(heading()).toBe('Solo habla con MongoDB')
    expect(screen.getByText('2 de 3')).toBeTruthy()
    await user.keyboard('k')
    expect(heading()).toBe('Solo es consumido por la API')
  })

  it('confirms with C and goes on to the next pending item', async () => {
    const { user, onConfirm } = setup()
    await user.keyboard('c')
    expect(onConfirm).toHaveBeenCalledWith(['AR-005'])
    expect(heading()).toBe('Solo habla con MongoDB')
  })

  it('discards with X, edits with E and selects with Space', async () => {
    const { user, onDiscard, onEdit } = setup()
    await user.keyboard('e')
    expect(onEdit).toHaveBeenCalledWith('AR-005')
    await user.keyboard(' ')
    expect(screen.getByText('1 seleccionado')).toBeTruthy()
    expect(screen.getByLabelText('Seleccionar AR-005').getAttribute('aria-checked')).toBe('true')
    await user.keyboard('x')
    expect(onDiscard).toHaveBeenCalledWith(['AR-005'])
  })

  it('ignores shortcuts while typing in the search box', async () => {
    const { user, onConfirm } = setup()
    await user.type(screen.getByPlaceholderText('Filtrar por texto o ID'), 'c')
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

describe('ReviewScreen scrolling', () => {
  it('does not move the page to keep the selected row in view', () => {
    const scrollIntoView = vi.fn()
    HTMLElement.prototype.scrollIntoView = scrollIntoView
    setup()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('returns to the top of the page when the type filter changes', async () => {
    const { user } = setup()
    const scrollTo = vi.fn()
    window.scrollTo = scrollTo
    await user.click(screen.getByRole('radio', { name: 'Calidad1' }))
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' })
  })
})

describe('ReviewScreen stacked order', () => {
  it('places the detail card before the list when the layout stacks', () => {
    setup()
    const detail = screen.getByRole('article', { name: 'Detalle de AR-005' })
    const list = screen.getByRole('region', { name: 'Ítems por revisar' })
    expect(detail.className).toContain('order-1')
    expect(detail.className).toContain('@4xl:order-2')
    expect(list.className).toContain('order-2')
    expect(list.className).toContain('@4xl:order-1')
  })
})

describe('ReviewScreen same-line notice', () => {
  it('offers to merge items that come from the same line', async () => {
    const { user, onDiscard } = setup()
    expect(screen.getByText('AR-005 y AR-006 salen de la misma línea.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Unir' }))
    expect(onDiscard).toHaveBeenCalledWith(['AR-006'])
  })

  it('hides the notice when the items are kept apart', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Mantener separadas' }))
    expect(screen.queryByText('AR-005 y AR-006 salen de la misma línea.')).toBeNull()
  })
})
