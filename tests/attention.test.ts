import { describe, expect, it } from 'vitest'
import { presentBoard } from '../src/core/present-board'
import { attention, reviewRowActions } from '../src/ui/lib/attention'
import { addInvalidWhen, copyProject, fixture, projectFixture } from './helpers/fixtures'

describe('attention', () => {
  it('lists a parseable proposed item with a dangling related as an error, not as missing', () => {
    const board = presentBoard(fixture('broken', 'dangling-related'))
    const rows = attention(board)

    expect(board.items.map((item) => item.id)).toEqual(['BR-010'])
    expect(board.rejected).toEqual([])
    expect(rows).toHaveLength(1)
    expect(rows).toHaveLength(waiting(board))
    expect(rows[0]).toMatchObject({
      id: 'BR-010',
      title: 'Referencia rota',
      tone: 'error',
      message: 'Reference DT-999 does not exist',
      line: 8,
    })
    expect(rows[0]?.item?.status).toBe('propuesto')
    expect(rows.filter((row) => row.tone === 'propuesto')).toEqual([])
    expect(reviewRowActions(rows[0]!)).toEqual({ confirm: false, edit: true, discard: true })
  })

  it('lists a parseable item whose relation target does not exist as an error', () => {
    const board = presentBoard(fixture('broken', 'dangling-target'))
    const rows = attention(board)

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: 'DT-009',
      tone: 'error',
      message: 'Reference DT-999 does not exist',
    })
    expect(rows[0]?.item).toBeDefined()
  })

  it('keeps a confirmed item with a check issue in Con error', () => {
    const board = presentBoard(fixture('broken', 'dangling-related'))
    const confirmed = {
      ...board,
      items: board.items.map((item) => (item.id === 'BR-010' ? { ...item, status: 'confirmado' as const } : item)),
    }
    const rows = attention(confirmed)

    expect(rows).toHaveLength(1)
    expect(rows[0]?.tone).toBe('error')
    expect(rows[0]?.item?.status).toBe('confirmado')
  })

  it('keeps clean proposed items as Propuesto and unreadable files as Con error', () => {
    const clean = presentBoard(projectFixture)
    const cleanRows = attention(clean)

    expect(cleanRows.map((row) => ({ id: row.id, tone: row.tone }))).toEqual([
      { id: 'BR-003', tone: 'propuesto' },
      { id: 'DT-002', tone: 'propuesto' },
      { id: 'HR-002', tone: 'propuesto' },
    ])
    expect(cleanRows).toHaveLength(waiting(clean))
    expect(reviewRowActions(cleanRows.find((row) => row.id === 'BR-003')!)).toEqual({ confirm: true, edit: true, discard: true })

    const dir = copyProject()
    addInvalidWhen(dir)
    const broken = presentBoard(dir)
    const rows = attention(broken)
    expect(rows.map((row) => ({ id: row.id, tone: row.tone }))).toEqual([
      { id: 'BR-003', tone: 'propuesto' },
      { id: 'DT-002', tone: 'propuesto' },
      { id: 'HR-002', tone: 'propuesto' },
      { id: 'HR-004', tone: 'error' },
    ])
    expect(rows).toHaveLength(waiting(broken))
    expect(rows.find((row) => row.id === 'HR-004')?.item).toBeUndefined()
    expect(reviewRowActions(rows.find((row) => row.id === 'HR-004')!)).toEqual({ confirm: false, edit: false, discard: false })
  })
})

function waiting(data: { items: { id: string; status: string }[]; issues: { file: string }[] }): number {
  const flagged = new Set(
    data.issues
      .map((issue) => /([A-Z]{2}-\d{3})\.md$/.exec(issue.file.replaceAll('\\', '/'))?.[1])
      .filter((id): id is string => Boolean(id)),
  )
  let proposed = 0
  for (const item of data.items) {
    if (flagged.has(item.id)) continue
    if (item.status === 'propuesto') proposed += 1
  }
  const orphans = [...flagged].filter((id) => !data.items.some((item) => item.id === id)).length
  const errors = data.items.filter((item) => flagged.has(item.id)).length + orphans
  return proposed + errors
}
