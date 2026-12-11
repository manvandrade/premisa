import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { readReviewer } from '../src/core/read-reviewer'

describe('readReviewer', () => {
  it('reads the name and email configured in that repository', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'premisa-reviewer-'))
    execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' })
    execFileSync('git', ['config', 'user.name', 'Ana'], { cwd: root, stdio: 'ignore' })
    execFileSync('git', ['config', 'user.email', 'ana@example.com'], { cwd: root, stdio: 'ignore' })

    expect(readReviewer(root)).toEqual({ name: 'Ana', email: 'ana@example.com' })
  })

  it('returns nulls when git has no identity', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'premisa-reviewer-'))
    const config = path.join(root, 'empty-gitconfig')
    writeFileSync(config, '')

    expect(
      readReviewer(root, {
        ...process.env,
        HOME: root,
        GIT_CONFIG_GLOBAL: config,
        GIT_CONFIG_NOSYSTEM: '1',
      }),
    ).toEqual({ name: null, email: null })
  })
})
