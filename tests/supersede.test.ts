import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { confirmItem, runCheck, validateItemFile, writeExports } from '../src/core/index'
import { briefFile, itemFile } from '../src/core/paths'
import { copyProject } from './helpers/fixtures'
import { createApp } from './helpers/api-app'

const demoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'demo')

/** Demo copy: it includes proposed BR-004, which the versioned fixture leaves out. */
function copyDemo(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-supersede-')), 'project')
  cpSync(demoRoot, dir, { recursive: true })
  return dir
}

function withSupersededBy(dir: string, id: string, target: string): void {
  const file = itemFile(dir, id)
  const raw = readFileSync(file, 'utf8')
  writeFileSync(file, raw.replace('\nsource:', `\nsuperseded_by: ${target}\nsource:`))
}

describe('confirmItem supersedes', () => {
  it('confirms BR-004, marks BR-001 as superseded and drops BR-001 from the exported files', () => {
    const dir = copyDemo()
    const original = readFileSync(itemFile(dir, 'BR-001'), 'utf8')

    const result = confirmItem(dir, 'BR-004', { supersedes: ['BR-001'] })
    expect(result).toMatchObject({ ok: true, changed: true })

    const confirmed = validateItemFile(itemFile(dir, 'BR-004'))
    expect(confirmed.ok && confirmed.item.status).toBe('confirmado')

    expect(existsSync(itemFile(dir, 'BR-001'))).toBe(true)
    const superseded = validateItemFile(itemFile(dir, 'BR-001'))
    expect(superseded.ok && superseded.item.status).toBe('confirmado')
    expect(superseded.ok && superseded.item.superseded_by).toBe('BR-004')
    expect(readFileSync(itemFile(dir, 'BR-001'), 'utf8')).toContain(original.split('\n').find((line) => line.startsWith('title:'))!)
    expect(readFileSync(itemFile(dir, 'BR-001'), 'utf8')).toContain('when: Pasaron más de 30 días desde la entrega')
    expect(readFileSync(itemFile(dir, 'BR-001'), 'utf8')).toContain('El plazo se cuenta desde la fecha de entrega del pedido.')

    expect(writeExports(dir, ['agents', 'constitution', 'brief'], false)).toMatchObject({ ok: true })

    const agents = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')
    const brief = readFileSync(briefFile(dir), 'utf8')
    const constitution = readFileSync(path.join(dir, '.specify/memory/constitution.md'), 'utf8')

    expect(agents).not.toMatch(/### BR-001\b/)
    expect(brief).not.toMatch(/### BR-001\b/)
    expect(brief).not.toMatch(/ítems:.*BR-001/)
    expect(constitution).not.toContain('BR-001')
    expect(brief).toContain('### BR-004')
  })

  it('keeps a superseded quality rule out of AGENTS.md', () => {
    const dir = copyProject()
    expect(confirmItem(dir, 'HR-002')).toMatchObject({ ok: true, changed: true })
    withSupersededBy(dir, 'HR-001', 'HR-002')

    expect(writeExports(dir, ['agents'], false)).toMatchObject({ ok: true })
    const agents = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')
    expect(agents).not.toContain('HR-001')
    expect(agents).toContain('HR-002')
  })

  it('writes nothing when a superseded id is missing or is the item itself', () => {
    const dir = copyDemo()
    const beforeNew = readFileSync(itemFile(dir, 'BR-004'), 'utf8')
    const beforeOld = readFileSync(itemFile(dir, 'BR-001'), 'utf8')

    expect(confirmItem(dir, 'BR-004', { supersedes: ['BR-999'] })).toMatchObject({ ok: false })
    expect(confirmItem(dir, 'BR-004', { supersedes: ['BR-004'] })).toMatchObject({ ok: false })
    expect(readFileSync(itemFile(dir, 'BR-004'), 'utf8')).toBe(beforeNew)
    expect(readFileSync(itemFile(dir, 'BR-001'), 'utf8')).toBe(beforeOld)
  })
})

describe('premisa check superseded_by', () => {
  it('fails when superseded_by points at a missing id', () => {
    const dir = copyProject()
    withSupersededBy(dir, 'BR-001', 'BR-999')
    const result = runCheck(dir)

    expect(result.exitCode).toBe(1)
    expect(result.issues.some((issue) => issue.code === 'broken-ref' && issue.message.includes('BR-999'))).toBe(true)
  })

  it('fails when superseded_by points at the item itself', () => {
    const dir = copyProject()
    withSupersededBy(dir, 'BR-001', 'BR-001')
    const result = runCheck(dir)

    expect(result.exitCode).toBe(1)
    expect(result.issues.some((issue) => issue.code === 'broken-ref' && issue.message.includes('BR-001'))).toBe(true)
  })
})

describe('POST /api/items/:id/confirm supersedes', () => {
  it('accepts supersedes and writes superseded_by on the replaced item', async () => {
    const dir = copyDemo()
    const response = await createApp(dir).request('/api/items/BR-004/confirm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ supersedes: ['BR-001'] }),
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ id: 'BR-004', status: 'confirmado' })
    const superseded = validateItemFile(itemFile(dir, 'BR-001'))
    expect(superseded.ok && superseded.item.superseded_by).toBe('BR-004')
    expect(existsSync(itemFile(dir, 'BR-001'))).toBe(true)
  })
})
