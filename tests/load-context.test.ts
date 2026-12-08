import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { formatItemError, loadContext } from '../src/core/index'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

describe('loadContext', () => {
  it('loads Box Hyrox items in filename order and keeps field lines', () => {
    const root = path.join(fixtures, 'box-hyrox')
    const result = loadContext(root)

    expect(result.errors).toEqual([])
    expect(result.items.map((entry) => entry.item.id)).toEqual([
      'AR-005',
      'BR-003',
      'DT-001',
      'DT-003',
      'HR-007',
    ])
    expect(result.items.some((entry) => entry.file.endsWith('README.txt'))).toBe(false)

    const membership = result.items.find((entry) => entry.item.id === 'BR-003')
    expect(membership?.lines.id).toBe(2)
    expect(membership?.lines['related.0']).toBe(11)
    expect(membership?.lines.source).toBe(12)
  })

  it('keeps a valid item when another file is empty', () => {
    const root = path.join(fixtures, 'broken', 'empty-file')
    const result = loadContext(root)
    const emptyFile = path.join(root, '.context', 'items', 'BR-008.md')

    expect(result.items.map((entry) => entry.item.id)).toEqual(['BR-003'])
    expect(result.errors.map(formatItemError)).toContain(
      `${emptyFile}:1: yaml: Frontmatter is missing`,
    )
  })

  it('reports a missing .context directory without throwing', () => {
    const root = path.join(fixtures, 'missing-context')
    const result = loadContext(root)

    expect(result.items).toEqual([])
    expect(result.errors).toEqual([
      {
        file: path.join(root, '.context'),
        line: 1,
        field: 'context',
        message: '.context directory not found',
      },
    ])
  })

  it('reports a missing items directory without throwing', () => {
    const root = path.join(fixtures, 'missing-items')
    const result = loadContext(root)

    expect(result.items).toEqual([])
    expect(result.errors).toEqual([
      {
        file: path.join(root, '.context', 'items'),
        line: 1,
        field: 'context',
        message: 'items directory not found',
      },
    ])
  })
})
