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
  vi.unstubAllGlobals()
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
    expect(screen.getByText('2 of 3')).toBeTruthy()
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
    expect(screen.getByText('1 selected')).toBeTruthy()
    expect(screen.getByLabelText('Select AR-005').getAttribute('aria-checked')).toBe('true')
    await user.keyboard('x')
    expect(onDiscard).toHaveBeenCalledWith(['AR-005'])
  })

  it('ignores shortcuts while typing in the search box', async () => {
    const { user, onConfirm } = setup()
    await user.type(screen.getByPlaceholderText('Filter by text or ID'), 'c')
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
    await user.click(screen.getByRole('radio', { name: 'Quality1' }))
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' })
  })
})

describe('ReviewScreen stacked order', () => {
  it('places the detail card before the list when the layout stacks', () => {
    setup()
    const detail = screen.getByRole('article', { name: 'Detail of AR-005' })
    const list = screen.getByRole('region', { name: 'Items to review' })
    expect(detail.className).toContain('order-1')
    expect(detail.className).toContain('@4xl:order-2')
    expect(list.className).toContain('order-2')
    expect(list.className).toContain('@4xl:order-1')
  })
})

describe('ReviewScreen layout', () => {
  it('shows the status tag once, next to the title, with room for the stamp', () => {
    setup()
    const detail = screen.getByRole('article', { name: 'Detail of AR-005' })
    const tags = detail.querySelectorAll('[data-slot="badge"]')
    const status = screen.getAllByText('Proposed')
    expect(status).toHaveLength(1)
    expect(detail.querySelector('[data-folio-stamp-slot]')).toBeTruthy()
    expect(detail.querySelector('[data-folio-stamp-anchor]')).toBeTruthy()
    expect(detail.querySelector('h2')?.nextElementSibling?.contains(status[0]!)).toBe(true)
    expect(tags.length).toBeGreaterThan(0)
  })
})

describe('ReviewScreen open source', () => {
  it('asks the server to open the cited source file', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ opened: true }), { status: 200, headers: { 'content-type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const onConfirm = vi.fn(async () => true)
    const sourceData: BoardData = {
      ...data,
      items: data.items.map((entry) =>
        entry.id === 'AR-005'
          ? {
              ...entry,
              sourcePreview: {
                file: 'sources/notas-reservas.md',
                focus: 44,
                lines: [{ number: 44, text: 'Solo es consumido por la API' }],
              },
            }
          : entry,
      ),
    }
    function Harness() {
      const [selectedId, setSelectedId] = useState<string | null>(null)
      return (
        <ReviewScreen
          data={sourceData}
          selectedId={selectedId}
          pendingId={null}
          confirmError={null}
          reviewed={0}
          onSelect={setSelectedId}
          onOpenItem={() => undefined}
          onConfirm={onConfirm}
          onDiscard={async () => true}
          onEdit={() => undefined}
        />
      )
    }
    render(<Harness />)
    const user = userEvent.setup()
    expect(document.querySelector('[data-folio-source-line="focus"]')).toBeTruthy()
    expect(document.querySelector('[data-folio-source-anchor="focus"]')).toBeTruthy()
    expect(document.querySelector('[data-folio-highlight]')).toBeTruthy()
    expect(document.querySelector('[data-folio-highlight-measure]')).toBeTruthy()
    expect(document.querySelector('.source-line-gutter')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Open source' }))
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sources/open',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ path: 'sources/notas-reservas.md' }),
      }),
    )
    vi.unstubAllGlobals()
  })
})

describe('ReviewScreen same-line notice', () => {
  it('offers to merge items that come from the same line', async () => {
    const { user, onDiscard } = setup()
    expect(screen.getByText('AR-005 and AR-006 come from the same line.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Merge' }))
    expect(onDiscard).toHaveBeenCalledWith(['AR-006'])
  })

  it('hides the notice when the items are kept apart', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Keep separate' }))
    expect(screen.queryByText('AR-005 and AR-006 come from the same line.')).toBeNull()
  })
})

describe('ReviewScreen supersede', () => {
  it('offers Confirm and supersede when an overlapping confirmed rule is marked', async () => {
    const onConfirm = vi.fn(async () => true)
    const overlapData: BoardData = {
      project: 'returns-api',
      layers: ['API'],
      items: [
        item('BR-004', 'Cliente registrado puede devolver hasta 60 días', 'sources/propuesta.md#L7', {
          when: 'Pasaron entre 31 y 60 días',
          then: 'Aceptar la devolución',
          appliesTo: ['POST /devoluciones'],
          flow: 'devolución',
          related: ['BR-001'],
        }),
        item('BR-001', 'Fuera de plazo no hay devolución', 'sources/notas.md#L8', {
          status: 'confirmado',
          when: 'Pasaron más de 30 días desde la entrega',
          then: 'Rechazar la devolución',
          appliesTo: ['POST /devoluciones'],
          flow: 'devolución',
        }),
      ],
      issues: [],
      summary: { byType: { BR: 2, AR: 0, DT: 0, HR: 0 }, byStatus: { propuesto: 1, confirmado: 1 } },
    }
    function Harness() {
      const [selectedId, setSelectedId] = useState<string | null>(null)
      return (
        <ReviewScreen
          data={overlapData}
          selectedId={selectedId}
          pendingId={null}
          confirmError={null}
          reviewed={0}
          onSelect={setSelectedId}
          onOpenItem={() => undefined}
          onConfirm={onConfirm}
          onDiscard={async () => true}
          onEdit={() => undefined}
        />
      )
    }
    render(<Harness />)
    const user = userEvent.setup()
    expect(screen.getByRole('button', { name: 'Confirm and continue' })).toBeTruthy()
    await user.click(screen.getByRole('checkbox', { name: 'Supersede BR-001' }))
    await user.click(screen.getByRole('button', { name: 'Confirm and supersede' }))
    expect(onConfirm).toHaveBeenCalledWith(['BR-004'], ['BR-001'])
  })
})
