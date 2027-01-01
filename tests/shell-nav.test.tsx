// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Shell } from '../src/ui/components/shell'
import type { ScreenName } from '../src/ui/components/sidebar'
import { LanguageProvider } from '../src/ui/lib/language'

beforeEach(() => {
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => undefined
  HTMLElement.prototype.releasePointerCapture = () => undefined
  HTMLElement.prototype.scrollIntoView = () => undefined
})

afterEach(() => {
  cleanup()
})

function Harness() {
  const [screenName, setScreenName] = useState<ScreenName>('board')
  const [query, setQuery] = useState('')
  return (
    <Shell
      project="returns-api"
      screen={screenName}
      reviewCount={3}
      snapshot={{ confirmed: 7, proposed: 3, errors: 1, layers: [], missing: false }}
      reviewer={{ name: 'Ada', email: 'ada@example.com' }}
      query={query}
      findings={[{ checkId: 'x', level: 'warn', file: 'sources/a.md', itemId: 'BR-001', messageKey: 'x', params: {}, anchor: 'item', actions: [], message: 'Found' }]}
      onQuery={setQuery}
      onNavigate={setScreenName}
    >
      <p>{screenName}</p>
      <p>{query}</p>
    </Shell>
  )
}

describe('top bar navigation', () => {
  it('replaces the sidebar with tabs, search, summary, and settings', async () => {
    const user = userEvent.setup()
    render(
      <LanguageProvider language="en">
        <Harness />
      </LanguageProvider>,
    )

    expect(screen.queryByRole('button', { name: 'Open navigation' })).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Main screens' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Board' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByText('7/11 confirmed')).toBeTruthy()
    expect(screen.getByText('1 finding')).toBeTruthy()
    expect(document.querySelector('[data-folio-anchor="home"]')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /Review/ }))
    expect(screen.getByText('review')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Generate' }))
    expect(screen.getByText('generate')).toBeTruthy()

    await user.keyboard('{Meta>}k{/Meta}')
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Search rules, IDs' }))

    await user.click(screen.getByRole('button', { name: 'Account' }))
    await user.click(screen.getByRole('menuitem', { name: 'Settings' }))
    expect(screen.getByText('settings')).toBeTruthy()
  })
})
