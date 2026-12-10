import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { formatIssue, inspectSourceRef, runCheck } from '../src/core/index'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

describe('runCheck', () => {
  it('reports the invalid when in HR-004', () => {
    const root = path.join(fixtures, 'test-project')
    const result = runCheck(root)

    expect(result.exitCode).toBe(1)
    expect(result.issues.map(formatIssue)).toEqual([
      `${path.join(root, '.context', 'items', 'HR-004.md')}:4: invalid: when: Invalid when`,
    ])
  })

  it('exits with 1 when an item file is empty', () => {
    const root = path.join(fixtures, 'broken', 'empty-file')
    const result = runCheck(root)

    expect(result.exitCode).toBe(1)
    expect(result.issues.map(formatIssue)).toContain(
      `${path.join(root, '.context', 'items', 'BR-008.md')}:1: invalid: yaml: Frontmatter is missing`,
    )
  })

  it('exits with 1 when related points at a missing id', () => {
    const root = path.join(fixtures, 'broken', 'dangling-related')
    const result = runCheck(root)

    expect(result.exitCode).toBe(1)
    expect(result.issues.map(formatIssue)).toContain(
      `${path.join(root, '.context', 'items', 'BR-010.md')}:8: broken-ref: Reference DT-999 does not exist`,
    )
  })

  it('exits with 1 when an item references itself', () => {
    const root = path.join(fixtures, 'broken', 'self-related')
    const result = runCheck(root)

    expect(result.exitCode).toBe(1)
    expect(result.issues.map(formatIssue)).toContain(
      `${path.join(root, '.context', 'items', 'BR-011.md')}:8: broken-ref: Reference BR-011 points at itself`,
    )
  })

  it('exits with 1 when a relation target does not exist', () => {
    const root = path.join(fixtures, 'broken', 'dangling-target')
    const result = runCheck(root)

    expect(result.exitCode).toBe(1)
    expect(result.issues.map(formatIssue)).toContain(
      `${path.join(root, '.context', 'items', 'DT-009.md')}:10: broken-ref: Reference DT-999 does not exist`,
    )
  })

  it('exits with 1 when the source file is missing', () => {
    const root = path.join(fixtures, 'broken', 'missing-source')
    const result = runCheck(root)

    expect(result.exitCode).toBe(1)
    expect(result.issues.map(formatIssue)).toContain(
      `${path.join(root, '.context', 'items', 'BR-012.md')}:8: missing-source: Source file does not exist`,
    )
  })

  it('exits with 1 when the source line is past the end of the file', () => {
    const root = path.join(fixtures, 'broken', 'source-line')
    const result = runCheck(root)

    expect(result.exitCode).toBe(1)
    expect(result.issues.map(formatIssue)).toContain(
      `${path.join(root, '.context', 'items', 'BR-013.md')}:8: source-line: Source line 9 is past the end of the file`,
    )
  })

  it('accepts a source line that exists and rejects a missing file, a late line and a path outside sources', () => {
    const root = path.join(fixtures, 'broken', 'source-line')

    expect(inspectSourceRef(root, 'sources/corta.md#L1')).toEqual({ ok: true })
    expect(inspectSourceRef(root, 'sources/corta.md#L9')).toMatchObject({ ok: false, code: 'source-line' })
    expect(inspectSourceRef(path.join(fixtures, 'broken', 'missing-source'), 'sources/no-existe.md#L1')).toMatchObject({
      ok: false,
      code: 'missing-source',
    })
    expect(inspectSourceRef(root, 'sources/../corta.md#L1')).toMatchObject({ ok: false, code: 'missing-source' })
  })

  it('exits with 1 when .context does not exist', () => {
    const root = path.join(fixtures, 'missing-context')
    const result = runCheck(root)

    expect(result.exitCode).toBe(1)
    expect(result.issues.map(formatIssue)).toEqual([
      `${path.join(root, '.context')}:1: missing-context: .context directory not found`,
    ])
  })
})
