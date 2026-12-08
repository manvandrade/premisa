import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { formatItemError, validateItemFile } from '../src/core/index'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

function fixture(...parts: string[]): string {
  return path.join(fixtures, ...parts)
}

describe('valid Box Hyrox items', () => {
  it('validates BR-003 about an expired membership', () => {
    const filePath = fixture('valid', 'BR-003.md')
    const result = validateItemFile(filePath)

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.item).toEqual({
      id: 'BR-003',
      type: 'BR',
      title: 'Sin membresía vigente no se puede reservar',
      status: 'confirmado',
      when: 'La membresía del socio está vencida',
      then: 'Rechazar la reserva y pedir renovación',
      applies_to: ['POST /reservas'],
      flow: 'reservar-clase',
      order: 1,
      related: ['DT-001'],
      source: 'sources/notas-coaches.md#L2',
    })
    expect(result.body).toContain('la clase de prueba gratuita no exige membresía')
  })

  it('validates AR-005 with layer, kind and stance together', () => {
    const filePath = fixture('valid', 'AR-005.md')
    const result = validateItemFile(filePath)

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.item).toMatchObject({
      id: 'AR-005',
      type: 'AR',
      layer: 'API',
      kind: 'capa',
      stance: 'evitar',
      related: ['AR-011'],
      source: 'sources/notas-coaches.md#L4',
    })
  })

  it('validates DT-003 Reserva with fields and a relation', () => {
    const filePath = fixture('valid', 'DT-003.md')
    const result = validateItemFile(filePath)

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.item).toMatchObject({
      id: 'DT-003',
      type: 'DT',
      title: 'Reserva',
      status: 'propuesto',
      fields: [
        { name: 'id', type: 'ObjectId' },
        { name: 'estado', type: 'enum', rule: 'BR-005' },
      ],
      relations: [{ target: 'DT-001', cardinality: '1-N' }],
      source: 'sources/modelo-datos.md#L12',
    })
  })
})

describe('invalid items report file and line', () => {
  it('reports a missing title at the start of the frontmatter', () => {
    const filePath = fixture('invalid', 'missing-title', 'BR-003.md')
    const result = validateItemFile(filePath)

    expect(formatItemError(expectError(result, 'title'))).toBe(
      `${filePath}:2: title: Title is required`,
    )
  })

  it('reports an unknown status on its own line', () => {
    const filePath = fixture('invalid', 'unknown-status', 'BR-001.md')
    const result = validateItemFile(filePath)

    expect(formatItemError(expectError(result, 'status'))).toBe(
      `${filePath}:5: status: Invalid status`,
    )
  })

  it('reports an id prefix that does not match the type', () => {
    const filePath = fixture('invalid', 'prefix-mismatch', 'AR-005.md')
    const result = validateItemFile(filePath)

    expect(formatItemError(expectError(result, 'id'))).toBe(
      `${filePath}:2: id: Prefix AR does not match type BR`,
    )
  })

  it('reports broken YAML with the parser line', () => {
    const filePath = fixture('invalid', 'broken-yaml', 'BR-003.md')
    const result = validateItemFile(filePath)
    const error = expectError(result, 'yaml')

    expect(error.line).toBe(4)
    expect(formatItemError(error)).toContain(
      `${filePath}:4: yaml: Plain value cannot start with reserved character @`,
    )
  })

  it('reports a filename that does not match the id', () => {
    const filePath = fixture('invalid', 'filename-mismatch', 'BR-999.md')
    const result = validateItemFile(filePath)

    expect(formatItemError(expectError(result, 'id'))).toBe(
      `${filePath}:2: id: Filename does not match id`,
    )
  })

  it('reports a business rule without then', () => {
    const filePath = fixture('invalid', 'missing-then', 'BR-004.md')
    const result = validateItemFile(filePath)

    expect(formatItemError(expectError(result, 'then'))).toBe(
      `${filePath}:2: then: Then is required`,
    )
  })

  it('reports a relation without target', () => {
    const filePath = fixture('invalid', 'missing-target', 'DT-004.md')
    const result = validateItemFile(filePath)

    expect(formatItemError(expectError(result, 'relations.0.target'))).toBe(
      `${filePath}:10: relations.0.target: Target is required`,
    )
  })
})

function expectError(
  result: ReturnType<typeof validateItemFile>,
  field: string,
): { file: string; line: number; field: string; message: string } {
  expect(result.ok).toBe(false)
  if (result.ok) {
    throw new Error('expected validation to fail')
  }
  const error = result.errors.find((item) => item.field === field)
  expect(error).toBeDefined()
  if (!error) {
    throw new Error(`missing error for ${field}`)
  }
  return error
}
