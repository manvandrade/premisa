import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { confirmItem, itemSchema, setItemStatus } from '../src/core/index'
import { itemSchema as schemaWithOptions } from '../src/core/item'
import { itemFile } from '../src/core/paths'
import { projectFixture } from './helpers/fixtures'

const source = 'sources/notas-coaches.md#L2'

describe('item schema', () => {
  it('accepts a quality rule with command and when', () => {
    const result = itemSchema.safeParse({
      id: 'HR-007',
      type: 'HR',
      title: 'Cobertura mínima de tests: 80%',
      status: 'confirmado',
      command: 'npm test -- --coverage',
      when: 'tarea',
      source,
    })

    expect(result.success).toBe(true)
  })

  it('rejects a quality rule without command', () => {
    const result = itemSchema.safeParse({
      id: 'HR-007',
      type: 'HR',
      title: 'Cobertura mínima de tests: 80%',
      status: 'confirmado',
      when: 'tarea',
      source,
    })

    expect(result.success).toBe(false)
  })

  it('rejects an architecture item with neither layer nor kind', () => {
    const result = itemSchema.safeParse({
      id: 'AR-010',
      type: 'AR',
      title: 'Lógica de negocio en el frontend',
      status: 'propuesto',
      stance: 'evitar',
      source,
    })

    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.error.issues.some((issue) => issue.path.join('.') === 'layer')).toBe(true)
  })

  it('accepts an architecture item with only a layer', () => {
    const result = itemSchema.safeParse({
      id: 'AR-010',
      type: 'AR',
      title: 'Lógica de negocio en el frontend',
      status: 'propuesto',
      layer: 'Frontend',
      source,
    })

    expect(result.success).toBe(true)
  })

  it('rejects an id that is not three digits', () => {
    const result = itemSchema.safeParse({
      id: 'BR-3',
      type: 'BR',
      title: 'Cupo',
      status: 'propuesto',
      when: 'La clase está llena',
      then: 'Abrir lista de espera',
      source,
    })

    expect(result.success).toBe(false)
  })

  it('rejects a related id outside the pattern', () => {
    const result = itemSchema.safeParse({
      id: 'BR-005',
      type: 'BR',
      title: 'Clase sin cupos',
      status: 'confirmado',
      when: 'La clase llegó a su cupo',
      then: 'Agregar a la lista de espera',
      related: ['API'],
      source,
    })

    expect(result.success).toBe(false)
  })

  it('rejects a source that does not point at a line', () => {
    const result = itemSchema.safeParse({
      id: 'BR-005',
      type: 'BR',
      title: 'Clase sin cupos',
      status: 'confirmado',
      when: 'La clase llegó a su cupo',
      then: 'Agregar a la lista de espera',
      source: 'notas-coaches.md',
    })

    expect(result.success).toBe(false)
  })

  it('rejects a data item with an empty fields list', () => {
    const result = itemSchema.safeParse({
      id: 'DT-002',
      type: 'DT',
      title: 'Clase',
      status: 'propuesto',
      fields: [],
      source: 'sources/modelo-datos.md#L4',
    })

    expect(result.success).toBe(false)
  })

  it('accepts an optional superseded_by id and keeps status as propuesto or confirmado', () => {
    const result = itemSchema.safeParse({
      id: 'BR-001',
      type: 'BR',
      title: 'Fuera de plazo no hay devolución',
      status: 'confirmado',
      superseded_by: 'BR-004',
      when: 'Pasaron más de 30 días desde la entrega',
      then: 'Rechazar la devolución',
      source,
    })

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.status).toBe('confirmado')
    expect(result.data.superseded_by).toBe('BR-004')
  })
})

/** Keys the v1 schema accepts. Adding or removing one in item.ts must fail this test. */
const FROZEN_KEYS: Record<'BR' | 'AR' | 'DT' | 'HR', readonly string[]> = {
  BR: ['applies_to', 'flow', 'id', 'order', 'origin', 'related', 'review_note', 'scope', 'severity', 'source', 'status', 'superseded_by', 'then', 'title', 'type', 'when'],
  AR: ['decision', 'id', 'kind', 'layer', 'origin', 'reason', 'rejected_alternative', 'related', 'review_note', 'scope', 'severity', 'source', 'stance', 'status', 'superseded_by', 'title', 'type'],
  DT: ['definition', 'fields', 'id', 'origin', 'related', 'relations', 'review_note', 'scope', 'severity', 'source', 'status', 'superseded_by', 'title', 'type'],
  HR: ['command', 'id', 'origin', 'related', 'review_note', 'scope', 'severity', 'source', 'status', 'superseded_by', 'title', 'type', 'when'],
}

const FROZEN_NESTED: Record<string, readonly string[]> = {
  fields: ['name', 'rule', 'type'],
  relations: ['cardinality', 'target'],
}

const ID_PATTERN = /^[A-Z]{2,4}-\d{3}$/

const sourceLine = 'sources/notas.md#L2'

describe('frozen item schema', () => {
  it('accepts only the frozen frontmatter keys and the frozen id pattern', () => {
    const options = schemaOptions(schemaWithOptions)
    expect(options.map((option) => typeName(option)).sort()).toEqual(['AR', 'BR', 'DT', 'HR'])

    for (const option of options) {
      const type = typeName(option) as 'BR' | 'AR' | 'DT' | 'HR'
      expect(Object.keys(option.shape).sort()).toEqual([...FROZEN_KEYS[type]])
      for (const [key, nested] of Object.entries(FROZEN_NESTED)) {
        if (!(key in option.shape)) continue
        expect(objectKeys(option.shape[key])).toEqual([...nested])
      }
    }

    expect(itemSchema.safeParse(fullItem('BR')).success).toBe(true)
    expect(itemSchema.safeParse(fullItem('AR')).success).toBe(true)
    expect(itemSchema.safeParse(fullItem('DT')).success).toBe(true)
    expect(itemSchema.safeParse(fullItem('HR')).success).toBe(true)

    for (const type of ['BR', 'AR', 'DT', 'HR'] as const) {
      const extra = { ...fullItem(type), future_key: 'no' }
      expect(itemSchema.safeParse(extra).success).toBe(false)
    }

    for (const id of ['BR-001', 'BR-000', 'ZZ-999', 'ABCD-001', 'AB-123']) {
      expect(ID_PATTERN.test(id)).toBe(true)
      expect(idRejected(id)).toBe(false)
    }
    for (const id of ['A-001', 'ABCDE-001', 'BR-01', 'BR-0001', 'BR-00A', 'br-001', 'BR001', '']) {
      expect(ID_PATTERN.test(id)).toBe(false)
      expect(idRejected(id)).toBe(true)
    }
  })

  it('reports file and line and does not rewrite an item with an unknown key', () => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-unknown-key-')), 'project')
    cpSync(projectFixture, dir, { recursive: true })
    const file = itemFile(dir, 'DT-002')
    const withKey = readFileSync(file, 'utf8').replace('\nsource:', '\nfuture_key: desde-el-futuro\nsource:')
    writeFileSync(file, withKey)
    const before = readFileSync(file)
    const line = withKey.split('\n').findIndex((entry) => entry.startsWith('future_key:')) + 1

    const confirmed = confirmItem(dir, 'DT-002')
    expect(confirmed.ok).toBe(false)
    if (confirmed.ok) return
    expect(confirmed.message).toContain(`${file}:${line}:`)
    expect(readFileSync(file).equals(before)).toBe(true)

    const changed = setItemStatus(dir, 'DT-002', 'confirmado')
    expect(changed.ok).toBe(false)
    if (changed.ok) return
    expect(changed.message).toContain(`${file}:${line}:`)
    expect(readFileSync(file).equals(before)).toBe(true)
  })
})

type ShapeSchema = { shape: Record<string, unknown> }

function schemaOptions(schema: object): ShapeSchema[] {
  if ('options' in schema && Array.isArray(schema.options)) return schema.options as ShapeSchema[]
  return []
}

function typeName(option: ShapeSchema): string {
  const type = option.shape.type as { value?: unknown }
  if (typeof type?.value !== 'string') throw new Error('Item schema branch has no type literal')
  return type.value
}

function objectKeys(schema: unknown): string[] | undefined {
  let current = schema as { shape?: Record<string, unknown>; unwrap?: () => unknown }
  for (let depth = 0; depth < 6 && current.shape === undefined && typeof current.unwrap === 'function'; depth += 1) {
    current = current.unwrap() as typeof current
  }
  return current.shape ? Object.keys(current.shape).sort() : undefined
}

function idRejected(id: string): boolean {
  const result = itemSchema.safeParse({
    id,
    type: 'BR',
    title: 'Cupo',
    status: 'propuesto',
    when: 'La clase está llena',
    then: 'Abrir lista de espera',
    source: sourceLine,
  })
  return !result.success && result.error.issues.some((issue) => issue.message === 'Invalid id')
}

function fullItem(type: 'BR' | 'AR' | 'DT' | 'HR'): Record<string, unknown> {
  const common = {
    id: `${type}-001`,
    type,
    title: 'Título',
    status: 'propuesto' as const,
    severity: 'should' as const,
    scope: 'global' as const,
    origin: 'equipo',
    review_note: 'nota',
    related: ['BR-002'],
    source: sourceLine,
  }
  if (type === 'BR') {
    return { ...common, when: 'Cuando', then: 'Entonces', applies_to: ['socio'], flow: 'reserva', order: 1 }
  }
  if (type === 'AR') {
    return {
      ...common,
      layer: 'API',
      kind: 'patron',
      stance: 'usar',
      decision: 'Usar la API',
      reason: 'Un solo borde',
      rejected_alternative: 'Lógica en el cliente',
    }
  }
  if (type === 'DT') {
    return {
      ...common,
      definition: 'Una reserva',
      fields: [{ name: 'id', type: 'string', rule: 'Único' }],
      relations: [{ target: 'DT-002', cardinality: '1-N' }],
    }
  }
  return { ...common, id: 'HR-001', command: 'npm test', when: 'tarea' }
}
