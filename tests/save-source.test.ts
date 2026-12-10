import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { MAX_SOURCE_BYTES, listSources, saveSource } from '../src/core/index'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-source-')), 'project')
  cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })
  return dir
}

function sourceFile(dir: string, name: string): string {
  return path.join(dir, '.context', 'sources', name)
}

describe('saveSource', () => {
  it('normalizes the name to a markdown slug and writes it under sources', () => {
    const dir = copyProject()

    const coaches = saveSource(dir, 'Notas Nuevas.md', 'una nota\n')
    const text = saveSource(dir, 'reunion.txt', 'otra\n')
    const accent = saveSource(dir, 'Café.md', 'cafe\n')

    expect(coaches).toEqual({ ok: true, name: 'notas-nuevas.md', path: 'sources/notas-nuevas.md' })
    expect(text).toEqual({ ok: true, name: 'reunion.md', path: 'sources/reunion.md' })
    expect(accent).toEqual({ ok: true, name: 'cafe.md', path: 'sources/cafe.md' })
    expect(readFileSync(sourceFile(dir, 'notas-nuevas.md'), 'utf8')).toBe('una nota\n')
    expect(readFileSync(sourceFile(dir, 'reunion.md'), 'utf8')).toBe('otra\n')
  })

  it('does not overwrite an existing source', () => {
    const dir = copyProject()
    const file = sourceFile(dir, 'reglas-box.md')
    const before = readFileSync(file)

    const result = saveSource(dir, 'reglas-box.md', 'reemplazo\n')

    expect(result).toEqual({
      ok: false,
      code: 'already-exists',
      message: 'Source reglas-box.md already exists',
      path: 'sources/reglas-box.md',
    })
    expect(readFileSync(file).equals(before)).toBe(true)
  })

  it('rejects traversal, absolute paths and a name that normalizes to nothing', () => {
    const dir = copyProject()
    const sources = path.join(dir, '.context', 'sources')
    const before = readdirSync(sources)
    const outside = path.join(dir, 'secret.md')

    expect(saveSource(dir, '../secret.md', 'no')).toMatchObject({ ok: false, code: 'invalid-name' })
    expect(saveSource(dir, 'notas/secret.md', 'no')).toMatchObject({ ok: false, code: 'invalid-name' })
    expect(saveSource(dir, '/tmp/secret.md', 'no')).toMatchObject({ ok: false, code: 'invalid-name' })
    expect(saveSource(dir, '!!!', 'no')).toMatchObject({ ok: false, code: 'invalid-name' })

    expect(existsSync(outside)).toBe(false)
    expect(readdirSync(sources)).toEqual(before)
  })

  it('rejects a null character and a body over 512 KiB without writing', () => {
    const dir = copyProject()
    const sources = path.join(dir, '.context', 'sources')
    const before = readdirSync(sources)

    expect(saveSource(dir, 'nulo.md', 'hola\0')).toMatchObject({ ok: false, code: 'invalid-content' })
    expect(saveSource(dir, 'grande.md', 'a'.repeat(MAX_SOURCE_BYTES + 1))).toMatchObject({
      ok: false,
      code: 'too-large',
    })
    expect(readdirSync(sources)).toEqual(before)
    expect(readdirSync(sources).some((name) => name.endsWith('.tmp') || name.startsWith('.'))).toBe(false)
  })

  it('lists markdown sources and returns nothing when the directory is missing', () => {
    const dir = copyProject()

    expect(listSources(dir)).toEqual([
      'harness.md',
      'modelo-datos.md',
      'notas-arquitectura.md',
      'notas-reservas.md',
      'reglas-box.md',
    ])
    expect(listSources(path.join(dir, 'no-esta'))).toEqual([])
  })
})
