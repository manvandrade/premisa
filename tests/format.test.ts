import { describe, expect, it } from 'vitest'
import { cardinalityLabel, changedThisWeek, matchesQuery, relativeTime, sourceLabel } from '../src/ui/lib/format'

const now = new Date('2026-12-10T15:00:00')

describe('sourceLabel', () => {
  it('names the file and the line, and keeps an unparsed source', () => {
    expect(sourceLabel('sources/notas.md#L14')).toBe('notas.md · line 14')
    expect(sourceLabel('sources/notas.md#L14', true)).toBe('notas.md · l. 14')
    expect(sourceLabel('sin-linea')).toBe('sin-linea')
  })
})

describe('relativeTime', () => {
  it('describes the distance from now', () => {
    expect(relativeTime('2026-12-10T14:40:00', now)).toBe('less than 1 h ago')
    expect(relativeTime('2026-12-10T12:00:00', now)).toBe('3 h ago')
    expect(relativeTime('2026-12-09T14:00:00', now)).toBe('yesterday')
    expect(relativeTime('2026-12-07T18:00:00', now)).toBe('3 days ago')
    expect(relativeTime('2026-12-10T16:00:00', now)).toBe('')
    expect(relativeTime('no-es-fecha', now)).toBe('')
  })
})

describe('changedThisWeek', () => {
  it('counts items modified during the last seven days', () => {
    expect(
      changedThisWeek(
        [{ modifiedAt: '2026-12-09T15:00:00' }, { modifiedAt: '2026-12-01T15:00:00' }, { modifiedAt: '2026-12-11T15:00:00' }],
        now.getTime(),
      ),
    ).toBe(1)
  })
})

describe('matchesQuery', () => {
  const item = { id: 'BR-003', title: 'Membresía vencida', source: 'sources/reglas.md#L8', when: 'La membresía vence' }

  it('matches any visible field and accepts an empty query', () => {
    expect(matchesQuery(item, '  ')).toBe(true)
    expect(matchesQuery(item, 'br-003')).toBe(true)
    expect(matchesQuery(item, 'membresía')).toBe(true)
    expect(matchesQuery(item, 'no-está')).toBe(false)
  })
})

describe('cardinalityLabel', () => {
  it('shows the stored hyphen as a colon', () => {
    expect(cardinalityLabel('1-N')).toBe('1:N')
  })
})
