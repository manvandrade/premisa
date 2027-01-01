// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Board } from '../src/ui/components/board'
import { TooltipProvider } from '../src/ui/components/ui/tooltip'
import { LanguageProvider } from '../src/ui/lib/language'
import type { BoardData, BoardItem } from '../src/ui/lib/types'

afterEach(() => {
  cleanup()
})

function item(id: string, title: string, extra: Partial<BoardItem> = {}): BoardItem {
  return {
    id,
    type: id.slice(0, 2) as BoardItem['type'],
    title,
    status: 'propuesto',
    source: 'sources/notes.md#L12',
    modifiedAt: '2026-12-01T00:00:00.000Z',
    traced: true,
    ...extra,
  }
}

const data: BoardData = {
  project: 'returns-api',
  layers: ['API'],
  items: [
    item('BR-001', 'Refund after 30 days', { status: 'confirmado', when: 'late', then: 'reject' }),
    item('AR-001', 'API talks to MongoDB', { layer: 'API', kind: 'capa', stance: 'usar' }),
    item('DT-001', 'Return', { fields: [{ name: 'id', type: 'string' }] }),
    item('HR-001', 'Strict type checking', { command: 'npm run typecheck', when: 'commit' }),
  ],
  issues: [],
  findings: [{ checkId: 'dup', level: 'warn', file: 'sources/notes.md', itemId: 'AR-001', messageKey: 'dup', params: {}, anchor: 'item', actions: [], message: 'Found' }],
  summary: { byType: { BR: 1, AR: 1, DT: 1, HR: 1 }, byStatus: { propuesto: 3, confirmado: 1 } },
}

describe('Board redesign', () => {
  it('shows the KPI, pending rows, coloured type cards, and the Folio read action', () => {
    render(
      <LanguageProvider language="en">
        <TooltipProvider>
        <Board
          data={data}
          error={null}
          loading={false}
          query=""
          confirmError={null}
          onAdd={() => undefined}
          onReview={() => undefined}
          onOpenType={() => undefined}
          onGenerate={() => undefined}
        />
        </TooltipProvider>
      </LanguageProvider>,
    )

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('returns-api')
    expect(screen.getByText('1/4')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Read summary with Folio' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add context' })).toBeTruthy()
    expect(screen.getByText('Pending review')).toBeTruthy()
    expect(screen.getByTitle('Folio found something')).toBeTruthy()
    expect(document.querySelectorAll('[data-board-card]')).toHaveLength(4)
    expect(screen.getAllByText('BR')[0]?.getAttribute('data-variant')).toBe('br')
    expect(screen.getAllByText('AR')[0]?.getAttribute('data-variant')).toBe('ar')
  })
})
