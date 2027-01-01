// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { TypeBadge, StatusTag } from '../src/ui/components/item-badges'
import { ItemRow } from '../src/ui/components/item-row'
import { Button } from '../src/ui/components/ui/button'
import { LanguageProvider } from '../src/ui/lib/language'

afterEach(() => {
  cleanup()
})

describe('redesign primitives', () => {
  it('paints type badges with a colour per domain', () => {
    render(
      <>
        <TypeBadge type="BR" />
        <TypeBadge type="AR" />
        <TypeBadge type="DT" />
        <TypeBadge type="HR" />
      </>,
    )
    expect(screen.getByText('BR').getAttribute('data-variant')).toBe('br')
    expect(screen.getByText('AR').getAttribute('data-variant')).toBe('ar')
    expect(screen.getByText('DT').getAttribute('data-variant')).toBe('dt')
    expect(screen.getByText('HR').getAttribute('data-variant')).toBe('hr')
  })

  it('keeps the confirmed StatusTag label and a 36 px default button', () => {
    render(
      <LanguageProvider language="en">
        <StatusTag tone="confirmado" />
        <Button>Save</Button>
        <ItemRow>Pending item</ItemRow>
      </LanguageProvider>,
    )
    expect(screen.getByText('Confirmed')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('data-size')).toBe('default')
    expect(screen.getByRole('button', { name: 'Pending item' })).toBeTruthy()
  })
})
