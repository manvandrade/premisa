import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function filesUnder(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...filesUnder(full))
    else found.push(path.relative(repo, full))
  }
  return found
}

describe('tracked fixtures', () => {
  it('does not gitignore any file under tests/fixtures', () => {
    const paths = filesUnder(path.join(repo, 'tests', 'fixtures'))
    expect(paths.length).toBeGreaterThan(0)
    const result = spawnSync('git', ['check-ignore', '--stdin'], {
      cwd: repo,
      input: `${paths.join('\n')}\n`,
      encoding: 'utf8',
    })
    if (result.status === 1) {
      expect(result.stdout).toBe('')
      return
    }
    if (result.status === 0) {
      expect.fail(result.stdout)
    }
    expect.fail(result.stderr || `git check-ignore exited ${result.status}`)
  })
})
