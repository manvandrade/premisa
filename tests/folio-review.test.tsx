// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { ReviewScreen } from '../src/ui/components/screens'
import { LanguageProvider } from '../src/ui/lib/language'
import type { BoardData, BoardItem, FolioFinding } from '../src/ui/lib/types'

afterEach(() => {
  cleanup()
})

function item(id: string, title: string, extra: Partial<BoardItem> = {}): BoardItem {
  return {
    id,
    type: id.slice(0, 2) as BoardItem['type'],
    title,
    status: 'propuesto',
    source: 'sources/notes.md#L1',
    modifiedAt: '2026-12-01T00:00:00.000Z',
    traced: true,
    ...extra,
  }
}

const finding: FolioFinding = {
  checkId: 'hr-script',
  level: 'warn',
  itemId: 'HR-002',
  file: '.premisa/items/HR-002.md',
  line: 9,
  messageKey: 'folio.missingScript',
  params: { id: 'HR-002', command: 'npm run typecheck', script: 'typecheck' },
  anchor: 'item',
  actions: ['open-item', 'dismiss'],
  message: 'HR-002 runs npm run typecheck, but package.json has no typecheck script',
}

const sourceFinding: FolioFinding = {
  checkId: 'format',
  level: 'error',
  itemId: 'HR-002',
  file: '.premisa/items/HR-002.md',
  line: 10,
  messageKey: 'folio.format',
  params: { message: 'Source file does not exist' },
  anchor: 'source-line',
  actions: ['open-source-line', 'dismiss'],
  message: 'Source file does not exist',
}

function board(findings: FolioFinding[] = []): BoardData {
  return {
    project: 'returns-api',
    layers: ['API'],
    items: [
      item('HR-002', 'Typecheck passes before merge', { command: 'npm run typecheck' }),
      item('BR-004', 'A registered customer can return within 60 days'),
    ],
    issues: [],
    findings,
    summary: { byType: { BR: 1, AR: 0, DT: 0, HR: 1 }, byStatus: { propuesto: 2, confirmado: 0 } },
  }
}

function renderReview(data: BoardData, language: 'en' | 'es' = 'en') {
  function Harness() {
    const [selectedId, setSelectedId] = useState<string | null>(data.items[0]?.id ?? null)
    return (
      <LanguageProvider language={language}>
        <ReviewScreen
          data={data}
          selectedId={selectedId}
          pendingId={null}
          confirmError={null}
          reviewed={0}
          onSelect={setSelectedId}
          onOpenItem={() => undefined}
          onConfirm={async () => true}
          onDiscard={async () => true}
          onEdit={() => undefined}
        />
      </LanguageProvider>
    )
  }
  render(<Harness />)
  return userEvent.setup()
}

describe('Review Folio row', () => {
  it('does not show Folio on a card without findings', () => {
    renderReview(board())
    expect(screen.queryByText('Folio')).toBeNull()
    expect(screen.queryByText('Valid format')).toBeNull()
    expect(screen.queryByText('No similar duplicates')).toBeNull()
  })

  it('shows the Folio row, actions and aria-live text when the item has a finding', async () => {
    const user = renderReview(board([finding]))
    const cardMessage = 'Runs npm run typecheck, but package.json has no typecheck script'
    expect(screen.getByText('Folio')).toBeTruthy()
    expect(screen.getByText(cardMessage).getAttribute('aria-live')).toBe('polite')
    expect(screen.queryByText(finding.message)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open item' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy()
    expect(document.querySelector('[data-folio-speech-row]')).toBeTruthy()
    expect(document.querySelector('.folio-speech-lane-box')).toBeTruthy()
    expect(document.querySelector('[data-folio-anchor="card"]')).toBeTruthy()
    expect(screen.queryByRole('img', { name: 'Folio, found something' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(cardMessage)).toBeNull()
  })

  it('shows See in source when the finding is about the source line', () => {
    renderReview(board([sourceFinding]))
    expect(screen.getByRole('button', { name: 'See in source' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open item' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy()
  })

  it('shows the Spanish Folio actions and a message without the item id', () => {
    renderReview(
      board([{ ...finding, message: 'HR-002 ejecuta npm run typecheck, pero package.json no tiene el script typecheck' }]),
      'es',
    )
    expect(screen.getByText('Ejecuta npm run typecheck, pero package.json no tiene el script typecheck')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Abrir ítem' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ignorar' })).toBeTruthy()
  })
})
