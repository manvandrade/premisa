import { describe, expect, it } from 'vitest'
import { itemSchema } from '../src/core/index'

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
})
