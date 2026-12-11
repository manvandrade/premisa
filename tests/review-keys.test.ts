import { describe, expect, it } from 'vitest'
import { nextPendingId, reviewKeyAction } from '../src/ui/lib/review-keys'

const ids = ['AR-005', 'AR-006', 'AR-007']

describe('reviewKeyAction', () => {
  it('moves with J and K inside the list', () => {
    expect(reviewKeyAction({ key: 'j' }, ids, 'AR-005')).toEqual({ type: 'select', id: 'AR-006' })
    expect(reviewKeyAction({ key: 'J' }, ids, 'AR-006')).toEqual({ type: 'select', id: 'AR-007' })
    expect(reviewKeyAction({ key: 'k' }, ids, 'AR-006')).toEqual({ type: 'select', id: 'AR-005' })
    expect(reviewKeyAction({ key: 'j' }, ids, 'AR-007')).toBeNull()
    expect(reviewKeyAction({ key: 'k' }, ids, 'AR-005')).toBeNull()
  })

  it('maps C, X, E and Space to actions on the current item', () => {
    expect(reviewKeyAction({ key: 'c' }, ids, 'AR-005')).toEqual({ type: 'confirm' })
    expect(reviewKeyAction({ key: 'x' }, ids, 'AR-005')).toEqual({ type: 'discard' })
    expect(reviewKeyAction({ key: 'e' }, ids, 'AR-005')).toEqual({ type: 'edit' })
    expect(reviewKeyAction({ key: ' ' }, ids, 'AR-005')).toEqual({ type: 'toggle' })
    expect(reviewKeyAction({ key: 'c' }, ids, null)).toBeNull()
  })

  it('ignores keys while typing or with modifiers', () => {
    expect(reviewKeyAction({ key: 'c', target: { tagName: 'INPUT' } as unknown as EventTarget }, ids, 'AR-005')).toBeNull()
    expect(reviewKeyAction({ key: 'x', target: { tagName: 'TEXTAREA' } as unknown as EventTarget }, ids, 'AR-005')).toBeNull()
    expect(reviewKeyAction({ key: 'j', target: { tagName: 'DIV', isContentEditable: true } as unknown as EventTarget }, ids, 'AR-005')).toBeNull()
    expect(reviewKeyAction({ key: 'c', metaKey: true }, ids, 'AR-005')).toBeNull()
    expect(reviewKeyAction({ key: 'k', ctrlKey: true }, ids, 'AR-006')).toBeNull()
  })
})

describe('nextPendingId', () => {
  it('skips items that are not pending and wraps around', () => {
    expect(nextPendingId(ids, new Set(['AR-005', 'AR-007']), 'AR-005')).toBe('AR-007')
    expect(nextPendingId(ids, new Set(['AR-005', 'AR-006']), 'AR-007')).toBe('AR-005')
    expect(nextPendingId(ids, new Set(['AR-006']), 'AR-006')).toBeNull()
  })
})
