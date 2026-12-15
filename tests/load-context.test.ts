import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { formatItemError, loadContext } from '../src/core/index'
import { projectDir, itemsDir, itemFile } from '../src/core/paths'
import { addInvalidWhen, copyProject, projectFixture } from './helpers/fixtures'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const projectIds = ['AR-001', 'AR-002', 'AR-003', 'BR-001', 'BR-002', 'BR-003', 'DT-001', 'DT-002', 'HR-001', 'HR-002']

describe('loadContext', () => {
  it('loads project items in filename order and keeps field lines', () => {
    const root = projectFixture
    const result = loadContext(root)

    expect(result.errors).toEqual([])
    expect(result.items.map((entry) => entry.item.id)).toEqual(projectIds)

    const rule = result.items.find((entry) => entry.item.id === 'BR-001')
    expect(rule?.lines.id).toBe(2)
    expect(rule?.lines['related.0']).toBe(17)
    expect(rule?.lines.source).toBe(18)
  })

  it('reports an invalid when and leaves that id out of the loaded items', () => {
    const root = copyProject()
    addInvalidWhen(root)
    const result = loadContext(root)

    expect(result.errors.map(formatItemError)).toEqual([`${itemFile(root, 'HR-004')}:4: when: Invalid when`])
    expect(result.items.map((entry) => entry.item.id)).toEqual(projectIds)
    expect(result.items.some((entry) => entry.item.id === 'HR-004')).toBe(false)
  })

  it('ignores a file that is not markdown', () => {
    const root = copyProject()
    writeFileSync(path.join(itemsDir(root), 'README.txt'), 'not an item\n')
    const result = loadContext(root)

    expect(result.errors).toEqual([])
    expect(result.items.map((entry) => entry.item.id)).toEqual(projectIds)
    expect(result.items.some((entry) => entry.file.endsWith('README.txt'))).toBe(false)
  })

  it('keeps a valid item when another file is empty', () => {
    const root = path.join(fixtures, 'broken', 'empty-file')
    const result = loadContext(root)
    const emptyFile = itemFile(root, 'BR-008')

    expect(result.items.map((entry) => entry.item.id)).toEqual(['BR-003'])
    expect(result.errors.map(formatItemError)).toContain(
      `${emptyFile}:1: yaml: Frontmatter is missing`,
    )
  })

  it('reports a missing .premisa directory without throwing', () => {
    const root = path.join(fixtures, 'missing-context')
    const result = loadContext(root)

    expect(result.items).toEqual([])
    expect(result.errors).toEqual([
      {
        file: projectDir(root),
        line: 1,
        field: 'context',
        message: '.premisa directory not found',
      },
    ])
  })

  it('reports a missing items directory without throwing', () => {
    const root = path.join(fixtures, 'missing-items')
    const result = loadContext(root)

    expect(result.items).toEqual([])
    expect(result.errors).toEqual([
      {
        file: itemsDir(root),
        line: 1,
        field: 'context',
        message: 'items directory not found',
      },
    ])
  })
})
