// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Shell } from '../src/ui/components/shell'
import { LanguageProvider } from '../src/ui/lib/language'
import { FolioProvider } from '../src/ui/lib/folio-provider'

afterEach(() => {
  cleanup()
  document.body.querySelectorAll('[data-folio-actor]').forEach((node) => node.remove())
})

function renderShell() {
  return render(
    <LanguageProvider language="en">
      <FolioProvider findings={[]} onFolio={() => undefined}>
        <Shell
          project="returns-api"
          screen="board"
          crumb="Board"
          activeType={null}
          progress={{ BR: { confirmed: 0, total: 0 }, AR: { confirmed: 0, total: 0 }, DT: { confirmed: 0, total: 0 }, HR: { confirmed: 0, total: 0 } }}
          reviewCount={0}
          snapshot={null}
          reviewer={null}
          query=""
          onQuery={() => undefined}
          onNavigate={() => undefined}
          onOpenType={() => undefined}
          onFolio={() => undefined}
        >
          <p>Board</p>
        </Shell>
      </FolioProvider>
    </LanguageProvider>,
  )
}

describe('Folio actor layer', () => {
  it('mounts one fixed actor on the body and an invisible home anchor that does not take space', () => {
    renderShell()
    const actors = document.body.querySelectorAll('[data-folio-actor]')
    expect(actors).toHaveLength(1)
    const actor = actors[0] as HTMLElement
    expect(actor.parentElement).toBe(document.body)
    expect(actor.className).not.toMatch(/transition|animate-/)
    expect(actor.querySelector('.folio-pose')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Go to the first Folio finding' })).toBeTruthy()

    const anchor = document.querySelector('[data-folio-anchor="home"]') as HTMLElement
    expect(anchor).toBeTruthy()
    expect(anchor.getAttribute('aria-hidden')).toBe('true')
    expect(anchor.className).toContain('folio-home-anchor')
  })
})
