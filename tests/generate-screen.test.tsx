// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GenerateScreen } from '../src/ui/components/generate-screen'
import { LanguageProvider } from '../src/ui/lib/language'
import type { BoardData, BoardItem } from '../src/ui/lib/types'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function item(id: string, status: BoardItem['status'], extra: Partial<BoardItem> = {}): BoardItem {
  return {
    id,
    type: id.slice(0, 2) as BoardItem['type'],
    title: id,
    status,
    source: 'sources/notes.md#L1',
    modifiedAt: '2026-12-01T00:00:00.000Z',
    traced: true,
    ...extra,
  }
}

function board(items: BoardItem[]): BoardData {
  return {
    project: 'returns-api',
    language: 'es',
    layers: ['API'],
    destinations: { agents: true, claude: true, speckit: true },
    destinationsChosen: true,
    items,
    issues: [],
    summary: {
      byType: { BR: items.filter((entry) => entry.type === 'BR').length, AR: 0, DT: 0, HR: items.filter((entry) => entry.type === 'HR').length },
      byStatus: {
        propuesto: items.filter((entry) => entry.status === 'propuesto').length,
        confirmado: items.filter((entry) => entry.status === 'confirmado').length,
      },
    },
  }
}

function setup(items: BoardItem[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ agents: null, claude: null, constitution: null, brief: null }), { status: 200, headers: { 'content-type': 'application/json' } })),
  )
  render(
    <LanguageProvider language="es">
      <GenerateScreen data={board(items)} onReview={() => undefined} onOpenSettings={() => undefined} onDestinationsSaved={() => undefined} />
    </LanguageProvider>,
  )
}

describe('GenerateScreen include proposed', () => {
  it('hides the include-proposed switch when every item is confirmed', () => {
    setup([item('HR-001', 'confirmado', { command: 'npm test', when: 'commit' }), item('BR-001', 'confirmado', { when: 'Fuera de plazo', then: 'Rechazar' })])
    expect(screen.queryByRole('switch', { name: 'Incluir propuestos' })).toBeNull()
    expect(screen.queryByText('Incluir propuestos')).toBeNull()
  })

  it('shows the include-proposed switch when a proposed item can still be exported', () => {
    setup([item('HR-001', 'confirmado', { command: 'npm test', when: 'commit' }), item('BR-003', 'propuesto', { when: 'Defecto', then: 'Cambiar' })])
    expect(screen.getByRole('switch', { name: 'Incluir propuestos' })).toBeTruthy()
  })

  it('hides the switch when the only proposed items are superseded', () => {
    setup([
      item('BR-001', 'confirmado', { when: 'Fuera de plazo', then: 'Rechazar', supersededBy: 'BR-004' }),
      item('BR-004', 'propuesto', { when: 'Defecto', then: 'Cambiar', supersededBy: 'BR-005' }),
    ])
    expect(screen.queryByText('Incluir propuestos')).toBeNull()
  })
})

describe('GenerateScreen file tabs', () => {
  it('uses a pointer cursor on the file tabs', () => {
    setup([item('HR-001', 'confirmado', { command: 'npm test', when: 'commit' })])
    for (const name of ['AGENTS.md', 'CLAUDE.md', 'constitution.md', 'brief.md']) {
      expect(screen.getByRole('tab', { name }).className).toContain('cursor-pointer')
    }
  })
})

describe('GenerateScreen destination choice', () => {
  it('names each agent and the file it reads on the first visit', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ agents: null, claude: null, constitution: null, brief: null }), { status: 200, headers: { 'content-type': 'application/json' } })),
    )
    render(
      <LanguageProvider language="es">
        <GenerateScreen
          data={{ ...board([]), destinationsChosen: false, suggestedDestinations: { agents: true, claude: false, 'grok-build': false, copilot: false, speckit: false } }}
          onReview={() => undefined}
          onOpenSettings={() => undefined}
          onDestinationsSaved={() => undefined}
        />
      </LanguageProvider>,
    )
    expect(screen.getByText('Mayoría de los agentes')).toBeTruthy()
    expect(screen.getByText('AGENTS.md')).toBeTruthy()
    expect(screen.getByText('Claude Code')).toBeTruthy()
    expect(screen.getByText('CLAUDE.md')).toBeTruthy()
    expect(screen.getByText('Grok Build')).toBeTruthy()
    expect(screen.getByText('.cursor/rules/')).toBeTruthy()
    expect(screen.getByText('Copilot')).toBeTruthy()
    expect(screen.getByText('.github/')).toBeTruthy()
    expect(screen.getByText('Spec Kit')).toBeTruthy()
    expect(screen.getByText('.specify/')).toBeTruthy()
  })

  it('keeps the off-destinations line and a Settings link', () => {
    setup([item('HR-001', 'confirmado', { command: 'npm test', when: 'commit' })])
    expect(screen.getByText(/están apagados|está apagado/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cambiar en Ajustes' })).toBeTruthy()
  })
})
