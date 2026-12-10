import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { confirmItem, discardItem, fieldFileLine, rewriteItem, validateItemFile, writeItem } from '../src/core/index'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const testProject = path.join(fixtures, 'test-project')

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-write-')), 'project')
  cpSync(testProject, dir, { recursive: true })
  return dir
}

function itemFile(dir: string, id: string): string {
  return path.join(dir, '.context', 'items', `${id}.md`)
}

function diffLines(before: string, after: string): Array<{ before: string; after: string }> {
  const left = before.split('\n')
  const right = after.split('\n')
  const diffs: Array<{ before: string; after: string }> = []
  const count = Math.max(left.length, right.length)
  for (let index = 0; index < count; index += 1) {
    if (left[index] !== right[index]) diffs.push({ before: left[index] ?? '', after: right[index] ?? '' })
  }
  return diffs
}

describe('fieldFileLine', () => {
  it('points at the status line in the file and counts the opening fence once', () => {
    const filePath = path.join(testProject, '.context', 'items', 'DT-003.md')
    const fileLines = readFileSync(filePath, 'utf8').split('\n')
    const parsed = validateItemFile(filePath)

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    expect(fileLines[0]).toBe('---')
    const statusLine = fieldFileLine(parsed.lines, 'status')
    expect(statusLine).toBeTypeOf('number')
    if (statusLine === undefined) return

    expect(fileLines[statusLine - 1]).toBe('status: propuesto')
    expect(fileLines[statusLine - 2]).not.toMatch(/^status:/)
    expect(fileLines[statusLine]).not.toMatch(/^status:/)
  })
})

describe('rewriteItem', () => {
  it('rewrites test-project items byte for byte, including quotes and a comment', () => {
    const dir = copyProject()
    const coverage = itemFile(dir, 'AR-001')
    const commented = readFileSync(coverage, 'utf8').replace(
      'title: "Solo presentación: no aplica reglas de negocio"',
      'title: "Solo presentación: no aplica reglas de negocio" # comillas',
    )
    writeFileSync(coverage, commented)

    const names = readdirSync(path.join(dir, '.context', 'items')).filter((name) => name.endsWith('.md'))
    for (const name of names) {
      const file = path.join(dir, '.context', 'items', name)
      const before = readFileSync(file)
      const result = rewriteItem(dir, name.slice(0, -'.md'.length))

      if (name === 'HR-004.md') {
        expect(result.ok).toBe(false)
        expect(readFileSync(file).equals(before)).toBe(true)
        continue
      }
      expect(result.ok).toBe(true)
      expect(readFileSync(file).equals(before)).toBe(true)
    }
  })

  it('keeps CRLF bytes unchanged', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'DT-003')
    const crlf = Buffer.from(readFileSync(file, 'utf8').replace(/\n/g, '\r\n'))
    writeFileSync(file, crlf)

    expect(rewriteItem(dir, 'DT-003').ok).toBe(true)
    expect(readFileSync(file).equals(crlf)).toBe(true)
  })
})

describe('confirmItem', () => {
  it('changes exactly the status line of a proposed item', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'DT-003')
    const before = readFileSync(file, 'utf8')
    const result = confirmItem(dir, 'DT-003')

    expect(result).toMatchObject({ ok: true, changed: true })
    const after = readFileSync(file, 'utf8')
    expect(diffLines(before, after)).toEqual([{ before: 'status: propuesto', after: 'status: confirmado' }])

    const again = confirmItem(dir, 'DT-003')
    expect(again).toMatchObject({
      ok: true,
      changed: false,
      code: 'already-confirmed',
      message: 'DT-003 is already confirmado',
    })
    expect(readFileSync(file, 'utf8')).toBe(after)
  })

  it('does not write when the item is already confirmed', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'BR-003')
    const before = readFileSync(file)

    const result = confirmItem(dir, 'BR-003')

    expect(result).toMatchObject({
      ok: true,
      changed: false,
      code: 'already-confirmed',
      message: 'BR-003 is already confirmado',
    })
    expect(readFileSync(file).equals(before)).toBe(true)
  })

  it('changes one CRLF line and keeps the carriage returns', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'DT-003')
    const crlf = readFileSync(file, 'utf8').replace(/\n/g, '\r\n')
    writeFileSync(file, crlf)

    const result = confirmItem(dir, 'DT-003')

    expect(result).toMatchObject({ ok: true, changed: true })
    const after = readFileSync(file, 'utf8')
    expect(after.includes('\r\n')).toBe(true)
    expect(after.replace(/\r\n/g, '').includes('\n')).toBe(false)
    expect(diffLines(crlf, after)).toEqual([{ before: 'status: propuesto\r', after: 'status: confirmado\r' }])
  })

  it('returns not-found, invalid-id and invalid-file without writing', () => {
    const dir = copyProject()
    const missing = confirmItem(dir, 'BR-099')
    const invalidId = confirmItem(dir, '../BR-003')
    writeFileSync(itemFile(dir, 'BR-008'), 'not an item\n')
    const invalidFile = confirmItem(dir, 'BR-008')

    expect(missing).toMatchObject({ ok: false, code: 'not-found' })
    expect(invalidId).toMatchObject({ ok: false, code: 'invalid-id' })
    expect(invalidFile).toMatchObject({ ok: false, code: 'invalid-file' })
  })

  it('keeps quotes, spaces and the comment on the status line', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'DT-003')
    const raw = readFileSync(file, 'utf8').replace('status: propuesto', 'status: "propuesto"  # pendiente')
    writeFileSync(file, raw)

    const result = confirmItem(dir, 'DT-003')

    expect(result).toMatchObject({ ok: true, changed: true })
    const after = readFileSync(file, 'utf8')
    expect(diffLines(raw, after)).toEqual([
      { before: 'status: "propuesto"  # pendiente', after: 'status: "confirmado"  # pendiente' },
    ])
  })
})

describe('writeItem', () => {
  const proposed = {
    id: 'BR-009',
    type: 'BR',
    title: 'La clase de prueba no exige membresía',
    status: 'propuesto',
    when: 'El socio no tiene membresía',
    then: 'Permitir la clase de prueba',
    source: 'sources/notas-coaches.md#L2',
  }

  it('refuses to overwrite a confirmed item', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'BR-003')
    const before = readFileSync(file)

    const result = writeItem(dir, { ...proposed, id: 'BR-003' })

    expect(result).toEqual({
      ok: false,
      code: 'already-exists',
      message: 'Confirmed item BR-003 cannot be overwritten',
    })
    expect(readFileSync(file).equals(before)).toBe(true)
  })

  it('refuses an id that already exists', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'DT-003')
    const before = readFileSync(file)

    const result = writeItem(dir, {
      id: 'DT-003',
      type: 'DT',
      title: 'Otra reserva',
      status: 'propuesto',
      fields: [{ name: 'id', type: 'ObjectId' }],
      source: 'sources/modelo-datos.md#L12',
    })

    expect(result).toEqual({ ok: false, code: 'already-exists', message: 'Item DT-003 already exists' })
    expect(readFileSync(file).equals(before)).toBe(true)
  })

  it('does not write an invalid item', () => {
    const dir = copyProject()
    const itemsDir = path.join(dir, '.context', 'items')
    const before = readdirSync(itemsDir)

    const result = writeItem(dir, { ...proposed, then: undefined })

    expect(result.ok).toBe(false)
    expect(readdirSync(itemsDir)).toEqual(before)
    expect(readdirSync(itemsDir).some((name) => name.endsWith('.tmp'))).toBe(false)
  })

  it('does not create a new item that is already confirmed', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'BR-009')

    const result = writeItem(dir, { ...proposed, status: 'confirmado' })

    expect(result).toEqual({
      ok: false,
      code: 'not-proposed',
      message: 'New item BR-009 must start as propuesto',
    })
    expect(existsSync(file)).toBe(false)
  })

  it('discards a proposed item and keeps a confirmed one', () => {
    const dir = copyProject()
    const proposedFile = itemFile(dir, 'DT-003')
    const confirmedFile = itemFile(dir, 'BR-003')
    const confirmedBefore = readFileSync(confirmedFile)

    expect(discardItem(dir, 'DT-003')).toMatchObject({ ok: true, file: proposedFile })
    expect(existsSync(proposedFile)).toBe(false)

    const refused = discardItem(dir, 'BR-003')
    expect(refused).toMatchObject({ ok: false, code: 'confirmed' })
    expect(readFileSync(confirmedFile).equals(confirmedBefore)).toBe(true)
    expect(discardItem(dir, 'BR-999')).toMatchObject({ ok: false, code: 'not-found' })
  })

  it('writes a new proposed item that validates', () => {
    const dir = copyProject()
    const itemsDir = path.join(dir, '.context', 'items')

    const result = writeItem(dir, proposed)

    expect(result).toMatchObject({ ok: true })
    const parsed = validateItemFile(itemFile(dir, 'BR-009'))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.item).toMatchObject({ id: 'BR-009', status: 'propuesto', then: proposed.then })
    expect(readdirSync(itemsDir).some((name) => name.endsWith('.tmp') || name.startsWith('.'))).toBe(false)
  })
})
