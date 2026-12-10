import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const fixtures = path.join(projectRoot, 'tests', 'fixtures')
const tsx = path.join(projectRoot, 'node_modules', '.bin', 'tsx')
const cli = path.join(projectRoot, 'src', 'cli', 'index.ts')

describe('premisa check', () => {
  it('exits 1 for the invalid when in test-project', () => {
    const root = path.join(fixtures, 'test-project')
    const result = spawnSync(tsx, [cli, 'check', root], {
      encoding: 'utf8',
    })

    expect(result.status).toBe(1)
    expect(result.stdout).toContain(`${path.join(root, '.context', 'items', 'HR-004.md')}:4:`)
    expect(result.stdout).toContain('Invalid when')
  })

  it('exits 1 and prints the file and line for a broken project', () => {
    const root = path.join(fixtures, 'broken', 'dangling-related')
    const result = spawnSync(tsx, [cli, 'check', root], { encoding: 'utf8' })

    expect(result.status).toBe(1)
    expect(result.stdout).toContain(`${path.join(root, '.context', 'items', 'BR-010.md')}:8:`)
  })
})
