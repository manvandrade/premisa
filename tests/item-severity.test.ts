import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SEVERITY,
  itemSchema,
  itemSeverity,
  loadContext,
  parseScopeInput,
  runCheck,
  severityLabel,
  validateItemFile,
  writeItem,
} from '../src/core/index'
import { presentBoard } from '../src/core/present-board'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const source = 'sources/notas-reservas.md#L2'

const base = {
  id: 'BR-009',
  type: 'BR',
  title: 'Máximo dos reservas por día',
  status: 'propuesto',
  when: 'El socio ya tiene dos reservas ese día',
  then: 'Rechazar la reserva',
  source,
}

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-severity-')), 'project')
  cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })
  return dir
}

function itemFile(dir: string, id: string): string {
  return path.join(dir, '.context', 'items', `${id}.md`)
}

describe('severity, scope and origin in the item schema', () => {
  it('accepts must and should', () => {
    expect(itemSchema.safeParse({ ...base, severity: 'must' }).success).toBe(true)
    expect(itemSchema.safeParse({ ...base, severity: 'should' }).success).toBe(true)
  })

  it('rejects severity values that are not must or should', () => {
    for (const severity of ['debe', 'MUST', 'could', '', 1]) {
      const result = itemSchema.safeParse({ ...base, severity })
      expect(result.success).toBe(false)
      if (result.success) continue
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain('severity')
    }
  })

  it('accepts a global scope or a list of globs', () => {
    expect(itemSchema.safeParse({ ...base, scope: 'global' }).success).toBe(true)
    expect(itemSchema.safeParse({ ...base, scope: ['src/pagos/**', 'src/reservas/**'] }).success).toBe(true)
  })

  it('rejects a bare glob, an empty list and an empty glob as scope', () => {
    for (const scope of ['src/pagos/**', [], [''], ['src/**', '  '], 'Global']) {
      expect(itemSchema.safeParse({ ...base, scope }).success).toBe(false)
    }
  })

  it('accepts origin as free text and rejects an empty one', () => {
    expect(itemSchema.safeParse({ ...base, origin: 'Dirección del box: evitar clases llenas' }).success).toBe(true)
    expect(itemSchema.safeParse({ ...base, origin: '' }).success).toBe(false)
  })

  it('accepts the three keys on every type', () => {
    const extra = { severity: 'must', scope: 'global', origin: 'Equipo técnico' }
    const items = [
      { ...base, ...extra },
      { id: 'AR-009', type: 'AR', title: 'Capa API', status: 'propuesto', layer: 'API', source, ...extra },
      { id: 'DT-009', type: 'DT', title: 'clases', status: 'propuesto', fields: [{ name: 'id', type: 'string' }], source, ...extra },
      { id: 'HR-009', type: 'HR', title: 'Lint', status: 'propuesto', command: 'npm run lint', when: 'commit', source, ...extra },
    ]
    for (const item of items) expect(itemSchema.safeParse(item).success).toBe(true)
  })

  it('still loads an item without severity', () => {
    expect(itemSchema.safeParse(base).success).toBe(true)
  })
})

describe('itemSeverity', () => {
  it('treats a missing severity as should', () => {
    expect(DEFAULT_SEVERITY).toBe('should')
    expect(itemSeverity({})).toBe('should')
    expect(itemSeverity({ severity: 'must' })).toBe('must')
    expect(itemSeverity({ severity: 'should' })).toBe('should')
  })

  it('reads must as Obligatoria and should as Recomendada', () => {
    expect(severityLabel).toEqual({ must: 'Obligatoria', should: 'Recomendada' })
  })
})

describe('parseScopeInput', () => {
  it('reads empty as no scope, global as global and the rest as a list of globs', () => {
    expect(parseScopeInput('')).toBeUndefined()
    expect(parseScopeInput('   ')).toBeUndefined()
    expect(parseScopeInput(' Global ')).toBe('global')
    expect(parseScopeInput('src/pagos/**')).toEqual(['src/pagos/**'])
    expect(parseScopeInput('src/pagos/**, src/reservas/** ,')).toEqual(['src/pagos/**', 'src/reservas/**'])
  })
})

describe('severity in item files', () => {
  it('points at the severity line when its value is invalid', () => {
    const dir = copyProject()
    const file = itemFile(dir, 'BR-009')
    writeFileSync(
      file,
      `---\nid: BR-009\ntype: BR\ntitle: Máximo dos reservas\nstatus: propuesto\nseverity: debe\nwhen: x\nthen: y\nsource: ${source}\n---\n`,
    )

    const result = validateItemFile(file)

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toEqual([expect.objectContaining({ field: 'severity', line: 6 })])
  })

  it('does not report a missing severity in premisa check', () => {
    const dir = copyProject()
    expect(writeItem(dir, base)).toMatchObject({ ok: true })

    expect(loadContext(dir).errors.filter((error) => error.file.endsWith('BR-009.md'))).toEqual([])
    expect(loadContext(dir).items.some((entry) => entry.item.id === 'BR-009')).toBe(true)
    expect(runCheck(dir).issues.filter((issue) => issue.file.endsWith('BR-009.md'))).toEqual([])
  })

  it('writes severity, scope and origin right after status, in that order', () => {
    const dir = copyProject()
    const result = writeItem(dir, {
      ...base,
      origin: 'Dirección del box',
      scope: ['src/reservas/**'],
      severity: 'must',
    })

    expect(result).toMatchObject({ ok: true })
    const keys = readFileSync(itemFile(dir, 'BR-009'), 'utf8')
      .split('\n')
      .filter((line) => /^[a-z_]+:/.test(line))
      .map((line) => line.slice(0, line.indexOf(':')))
    expect(keys).toEqual(['id', 'type', 'title', 'status', 'severity', 'scope', 'origin', 'when', 'then', 'source'])
    const parsed = validateItemFile(itemFile(dir, 'BR-009'))
    expect(parsed.ok && parsed.item).toMatchObject({ severity: 'must', scope: ['src/reservas/**'], origin: 'Dirección del box' })
  })
})

describe('severity in the board', () => {
  it('resolves the severity and flags the items that do not declare it', () => {
    const dir = copyProject()
    writeItem(dir, base)
    writeItem(dir, { ...base, id: 'BR-010', severity: 'must', scope: 'global', origin: 'Dirección del box' })

    const board = presentBoard(dir)
    const missing = board.items.find((item) => item.id === 'BR-009')
    const declared = board.items.find((item) => item.id === 'BR-010')

    expect(missing).toMatchObject({ severity: 'should', severityMissing: true })
    expect(missing).not.toHaveProperty('scope')
    expect(missing).not.toHaveProperty('origin')
    expect(declared).toMatchObject({ severity: 'must', scope: 'global', origin: 'Dirección del box' })
    expect(declared).not.toHaveProperty('severityMissing')
  })
})
