// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsScreen } from '../src/ui/components/settings-screen'
import { LanguageProvider } from '../src/ui/lib/language'
import type { BoardData } from '../src/ui/lib/types'

beforeEach(() => {
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => undefined
  HTMLElement.prototype.releasePointerCapture = () => undefined
  HTMLElement.prototype.scrollIntoView = () => undefined
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const data: BoardData = {
  project: 'box-hyrox',
  language: 'es',
  layers: ['Frontend', 'API'],
  items: [],
  issues: [],
  summary: { byType: { BR: 0, AR: 0, DT: 0, HR: 0 }, byStatus: { propuesto: 0, confirmado: 0 } },
}

function setup(language: 'es' | 'en' = 'es') {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <LanguageProvider language={language}>
      <SettingsScreen data={{ ...data, language }} onSaved={() => undefined} />
    </LanguageProvider>,
  )
  return { user: userEvent.setup(), fetchMock }
}

describe('Settings language selector', () => {
  it('shows Español (es) and English (en)', async () => {
    const { user } = setup()
    expect(screen.getByRole('combobox', { name: 'Idioma' })).toBeTruthy()
    await user.click(screen.getByRole('combobox', { name: 'Idioma' }))
    expect(await screen.findByRole('option', { name: 'Español (es)' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'English (en)' })).toBeTruthy()
  })

  it('saves language es', async () => {
    const { user, fetchMock } = setup('es')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as { language: string }
    expect(body.language).toBe('es')
  })

  it('saves language en after choosing English', async () => {
    const { user, fetchMock } = setup('es')
    await user.click(screen.getByRole('combobox', { name: 'Idioma' }))
    await user.click(await screen.findByRole('option', { name: 'English (en)' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as { language: string }
    expect(body.language).toBe('en')
  })
})

describe('Settings agent files', () => {
  it('lists agent files first, with the agent as the title and the file as the detail', () => {
    setup()
    expect(screen.getByText('Archivos para agentes')).toBeTruthy()
    expect(screen.getByText('AGENTS.md viene activo y lo leen la mayoría de los agentes. El resto se enciende según las herramientas del equipo.')).toBeTruthy()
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

    const headings = screen.getAllByText(/Nombre del proyecto|Archivos para agentes/)
    expect(headings[0]?.textContent).toBe('Archivos para agentes')
  })
})
