import { describe, expect, it } from 'vitest'
import { accountCase } from '../src/ui/lib/account'

const ana = { name: 'Ana', email: 'ana@example.com' }

describe('accountCase', () => {
  it('waits until the session is loaded', () => {
    expect(accountCase(null, false)).toEqual({ kind: 'unloaded' })
    expect(accountCase(ana, false)).toEqual({ kind: 'unloaded' })
  })

  it('asks for a git name when the session has none', () => {
    expect(accountCase({ name: '  ', email: null }, true)).toEqual({ kind: 'anonymous' })
    expect(accountCase(null, true)).toEqual({ kind: 'anonymous' })
  })

  it('keeps the person and drops a blank email', () => {
    expect(accountCase(ana, true)).toEqual({ kind: 'named', name: 'Ana', email: 'ana@example.com' })
    expect(accountCase({ name: 'Ana', email: '  ' }, true)).toEqual({ kind: 'named', name: 'Ana', email: null })
  })
})
