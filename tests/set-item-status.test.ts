import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { runCheck, setItemStatus, setItemsStatus, validateItemFile } from '../src/core/index'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-status-')), 'project')
  cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })
  return dir
}

const itemFile = (dir: string, id: string) => path.join(dir, '.context', 'items', `${id}.md`)

function changedLines(before: string, after: string): string[] {
  const left = before.split('\n')
  const right = after.split('\n')
  return right.filter((line, index) => left[index] !== line)
}

describe('setItemStatus', () => {
  it('confirms and undoes back to the exact same bytes', () => {
    const dir = copyProject()
    const original = readFileSync(itemFile(dir, 'DT-003'))

    expect(setItemStatus(dir, 'DT-003', 'confirmado')).toMatchObject({ ok: true, previous: 'propuesto' })
    expect(readFileSync(itemFile(dir, 'DT-003'), 'utf8')).toContain('status: confirmado')

    expect(setItemStatus(dir, 'DT-003', 'propuesto')).toMatchObject({ ok: true, previous: 'confirmado' })
    expect(readFileSync(itemFile(dir, 'DT-003')).equals(original)).toBe(true)
  })

  it('keeps quotes and CRLF line endings on the status line', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'DT-003')
    const crlf = readFileSync(file, 'utf8').replace('status: propuesto', "status: 'propuesto'").replace(/\n/g, '\r\n')
    writeFileSync(file, crlf)

    setItemStatus(dir, 'DT-003', 'confirmado')
    expect(readFileSync(file, 'utf8')).toBe(crlf.replace("status: 'propuesto'", "status: 'confirmado'"))
    setItemStatus(dir, 'DT-003', 'propuesto')
    expect(readFileSync(file, 'utf8')).toBe(crlf)
  })

  it('sends a confirmed item back to review changing only status and review_note', () => {
    const dir = copyProject()
    const before = readFileSync(itemFile(dir, 'BR-003'), 'utf8')

    const result = setItemStatus(dir, 'BR-003', 'propuesto', 'La regla cambió: el plan nuevo')
    const after = readFileSync(itemFile(dir, 'BR-003'), 'utf8')

    expect(result).toMatchObject({ ok: true, previous: 'confirmado' })
    expect(changedLines(before, after.replace(/^review_note: .*\n/m, ''))).toEqual(['status: propuesto'])
    expect(after.split('\n').length).toBe(before.split('\n').length + 1)
    expect(after).toMatch(/^status: propuesto\nreview_note: "La regla cambió: el plan nuevo"$/m)

    const parsed = validateItemFile(itemFile(dir, 'BR-003'))
    expect(parsed.ok && parsed.item.review_note).toBe('La regla cambió: el plan nuevo')
    expect(runCheck(dir).issues.filter((issue) => issue.file.endsWith('BR-003.md'))).toEqual([])
  })

  it('replaces an existing review_note instead of adding a second one', () => {
    const dir = copyProject()
    setItemStatus(dir, 'BR-003', 'propuesto', 'primero')
    setItemStatus(dir, 'BR-003', 'confirmado')
    setItemStatus(dir, 'BR-003', 'propuesto', 'segundo\ncon salto')

    const text = readFileSync(itemFile(dir, 'BR-003'), 'utf8')
    expect(text.match(/review_note:/g)).toHaveLength(1)
    expect(text).toContain('review_note: "segundo\\ncon salto"')
  })

  it('rejects invalid transitions and unknown items', () => {
    const dir = copyProject()
    expect(setItemStatus(dir, 'BR-003', 'confirmado')).toMatchObject({ ok: false, code: 'unchanged' })
    expect(setItemStatus(dir, 'BR-099', 'confirmado')).toMatchObject({ ok: false, code: 'not-found' })
    expect(setItemStatus(dir, '../BR-003', 'confirmado')).toMatchObject({ ok: false, code: 'invalid-id' })
    expect(setItemStatus(dir, 'DT-003', 'confirmado', 'motivo')).toMatchObject({ ok: false, code: 'invalid-note' })
  })

  it('changes nothing in a batch when one item cannot change', () => {
    const dir = copyProject()
    const before = readFileSync(itemFile(dir, 'DT-003'), 'utf8')

    const result = setItemsStatus(dir, ['DT-003', 'BR-003'], 'confirmado')
    expect(result).toMatchObject({ ok: false, id: 'BR-003', code: 'unchanged' })
    expect(readFileSync(itemFile(dir, 'DT-003'), 'utf8')).toBe(before)

    expect(setItemsStatus(dir, ['DT-003', 'BR-004'], 'confirmado')).toMatchObject({ ok: true, changed: ['DT-003', 'BR-004'] })
  })
})
