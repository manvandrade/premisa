import { describe, expect, it } from 'vitest'
import { nextFreeId } from '../src/core/index'

describe('nextFreeId', () => {
  it('returns one past the highest id and does not reuse a gap', () => {
    expect(nextFreeId(['BR-003', 'BR-001', 'AR-010'], 'BR')).toEqual({ ok: true, id: 'BR-004' })
    expect(nextFreeId([], 'DT')).toEqual({ ok: true, id: 'DT-001' })
    expect(nextFreeId(['HR-998'], 'HR')).toEqual({ ok: true, id: 'HR-999' })
    expect(nextFreeId(['BR-003', 'BR-001'], 'BR', 'RN')).toEqual({ ok: true, id: 'RN-004' })
  })

  it('fails with a code when the next id would pass 999', () => {
    expect(nextFreeId(['BR-999'], 'BR')).toEqual({ ok: false, code: 'id-exhausted' })
  })
})
