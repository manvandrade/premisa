import { cpSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { itemFile } from '../../src/core/paths'

const testsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const fixturesDir = path.join(testsDir, 'fixtures')

/** Versioned example project. A copy of templates/demo, kept independent of it. */
export const projectFixture = path.join(fixturesDir, 'project')

export function fixture(...parts: string[]): string {
  return path.join(fixturesDir, ...parts)
}

/** Copy the versioned project into a temp directory. */
export function copyProject(prefix = 'premisa-'): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), prefix)), 'project')
  cpSync(projectFixture, dir, { recursive: true })
  return dir
}

/** HR with `when: deploy`, valid everywhere else. Line 4 is the invalid when. */
export const invalidWhenItem = fixture('broken', 'invalid-when', '.premisa', 'items', 'HR-004.md')

/** Drop the invalid HR into a copy of the versioned project. Its source line already exists there. */
export function addInvalidWhen(dir: string): void {
  cpSync(invalidWhenItem, itemFile(dir, 'HR-004'))
}
