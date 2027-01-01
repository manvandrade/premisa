import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { runCheck } from '../src/core/check'
import { runFolio } from '../src/core/folio'
import { itemFile } from '../src/core/paths'
import { copyProject, fixture } from './helpers/fixtures'
import { brItem, emptyFolioDir, hrItem, writeFolioProject } from './helpers/folio-project'

function findingsOf(root: string, checkId: string) {
  return runFolio(root).findings.filter((finding) => finding.checkId === checkId)
}

describe('migrated Folio checks', () => {
  it('reports the same format errors as runCheck and stays silent when the format is valid', () => {
    const broken = fixture('broken', 'invalid-when')
    const format = findingsOf(broken, 'format')
    const issues = runCheck(broken).issues.filter((issue) => issue.code === 'invalid' || issue.code === 'duplicate-id' || issue.code === 'missing-source' || issue.code === 'source-line' || issue.code === 'missing-context')
    expect(format.map((finding) => `${finding.file}:${finding.line}`)).toEqual(issues.map((issue) => `${issue.file}:${issue.line}`))
    expect(format.every((finding) => finding.level === 'error')).toBe(true)

    const valid = copyProject()
    expect(findingsOf(valid, 'format')).toEqual([])
  })

  it('flags two live items that share a title, matching the review bar', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, {
      'BR-001': brItem('BR-001', { title: 'Same title', status: 'confirmado' }),
      'BR-002': brItem('BR-002', { title: 'Same title' }),
    })
    const duplicates = findingsOf(root, 'similar-duplicate')
    expect(duplicates.map((finding) => finding.itemId).sort()).toEqual(['BR-001', 'BR-002'])
    expect(duplicates[0]?.level).toBe('warn')
  })

  it('reports a missing related id the same way runCheck does', () => {
    const root = fixture('broken', 'dangling-related')
    const refs = findingsOf(root, 'references')
    expect(refs.some((finding) => finding.itemId === 'BR-010' && finding.params.ref === 'DT-999')).toBe(true)
    expect(runCheck(root).issues.some((issue) => issue.code === 'broken-ref')).toBe(true)
  })
})

describe('HR script check', () => {
  it('warns when npm run names a script that package.json does not have', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'HR-002': hrItem('HR-002') }, { packageJson: { scripts: { test: 'vitest run' } } })
    const findings = findingsOf(root, 'hr-script')
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({
      itemId: 'HR-002',
      level: 'warn',
      file: itemFile(root, 'HR-002'),
      line: 8,
      messageKey: 'folio.missingScript',
      params: { id: 'HR-002', command: 'npm run typecheck', script: 'typecheck' },
    })
  })

  it('stays silent when the script exists', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'HR-002': hrItem('HR-002') }, { packageJson: { scripts: { typecheck: 'tsc --noEmit' } } })
    expect(findingsOf(root, 'hr-script')).toEqual([])
  })

  it('stays silent when the project has no package.json', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'HR-002': hrItem('HR-002') })
    expect(findingsOf(root, 'hr-script')).toEqual([])
  })

  it('ignores npm test, which is not npm run', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'HR-001': hrItem('HR-001', { command: 'npm test' }) }, { packageJson: { scripts: { test: 'vitest run' } } })
    expect(findingsOf(root, 'hr-script')).toEqual([])
  })
})

describe('scope glob check', () => {
  it('stays silent when the glob matches a file', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'BR-001': brItem('BR-001', { scope: '\n  - src/pagos/**' }) })
    mkdirSync(path.join(root, 'src', 'pagos'), { recursive: true })
    writeFileSync(path.join(root, 'src', 'pagos', 'index.ts'), 'export {}\n')
    expect(findingsOf(root, 'scope-glob')).toEqual([])
  })

  it('warns and suggests the folder when the glob looks like a typo', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'BR-001': brItem('BR-001', { scope: '\n  - src/pago/**' }) })
    mkdirSync(path.join(root, 'src', 'pagos'), { recursive: true })
    const findings = findingsOf(root, 'scope-glob')
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({
      itemId: 'BR-001',
      level: 'warn',
      messageKey: 'folio.globTypo',
      params: { id: 'BR-001', glob: 'src/pago/**', suggestion: 'src/pagos' },
    })
  })

  it('stays silent when nothing matches and no folder is similar', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'BR-001': brItem('BR-001', { scope: '\n  - src/pagos/**' }) })
    expect(findingsOf(root, 'scope-glob')).toEqual([])
  })

  it('stays silent when the closest folder is edit distance 3', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'BR-001': brItem('BR-001', { scope: '\n  - xyz/foo/**' }) })
    mkdirSync(path.join(root, 'src'), { recursive: true })
    expect(findingsOf(root, 'scope-glob')).toEqual([])
  })
})

describe('warn findings skip superseded items', () => {
  it('does not warn about a superseded item missing script, glob typo or duplicate title', () => {
    const root = emptyFolioDir()
    writeFolioProject(
      root,
      {
        'BR-001': brItem('BR-001', { title: 'Shared', status: 'confirmado' }),
        'BR-002': brItem('BR-002', {
          title: 'Shared',
          status: 'confirmado',
          supersededBy: 'BR-001',
          scope: '\n  - src/pago/**',
        }),
        'HR-002': hrItem('HR-002', { status: 'confirmado', supersededBy: 'HR-001' }),
        'HR-001': hrItem('HR-001', { command: 'npm test', status: 'confirmado' }),
      },
      { packageJson: { scripts: { test: 'vitest run' } } },
    )
    mkdirSync(path.join(root, 'src', 'pagos'), { recursive: true })

    const warns = runFolio(root).findings.filter((finding) => finding.level !== 'error')
    expect(warns.filter((finding) => finding.itemId === 'BR-002' || finding.itemId === 'HR-002')).toEqual([])
    expect(warns.some((finding) => finding.checkId === 'similar-duplicate' && finding.itemId === 'BR-001')).toBe(false)
  })

  it('still reports a format error on a superseded item file that does not load', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, {
      'BR-001': brItem('BR-001', { status: 'confirmado' }),
      'HR-004': `---
id: HR-004
type: HR
title: Broken
status: confirmado
command: npm test
when: deploy
superseded_by: BR-001
source: sources/notes.md#L1
---

Broken when.
`,
    })
    const errors = runFolio(root).findings.filter((finding) => finding.level === 'error')
    expect(errors.some((finding) => finding.file.endsWith('HR-004.md'))).toBe(true)
  })
})
