import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { presentBoard } from '../src/core/present-board'
import { formatFolioFinding, presentFolioFinding, runFolio } from '../src/core/folio'
import { itemFile } from '../src/core/paths'
import { emptyFolioDir, hrItem, writeFolioProject } from './helpers/folio-project'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tsx = path.join(projectRoot, 'node_modules', '.bin', 'tsx')
const cli = path.join(projectRoot, 'src', 'cli', 'index.ts')

describe('Folio parity', () => {
  it('shows the same warn findings in premisa check and on the board', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'HR-002': hrItem('HR-002') }, { packageJson: { scripts: { test: 'vitest run' } }, language: 'en' })

    const findings = runFolio(root).findings.filter((finding) => finding.level !== 'error')
    expect(findings).toHaveLength(1)

    const board = presentBoard(root)
    expect(board.findings.filter((finding) => finding.level !== 'error')).toEqual(
      findings.map((finding) => presentFolioFinding(finding, 'en')),
    )

    const checked = spawnSync(tsx, [cli, 'check', root], { encoding: 'utf8' })
    expect(checked.status).toBe(0)
    expect(checked.stdout).toBe(`${formatFolioFinding(findings[0]!, 'en')}\n`)
    expect(checked.stdout).toContain(`${itemFile(root, 'HR-002')}:8:`)
  })

  it('prints the Spanish Folio sentence when the project language is es', () => {
    const root = emptyFolioDir()
    writeFolioProject(root, { 'HR-002': hrItem('HR-002') }, { packageJson: { scripts: { test: 'vitest run' } }, language: 'es' })
    const checked = spawnSync(tsx, [cli, 'check', root], { encoding: 'utf8' })
    expect(checked.status).toBe(0)
    expect(checked.stdout).toContain('typecheck')
    expect(checked.stdout).toContain('HR-002 ejecuta npm run typecheck, pero package.json no tiene el script typecheck')
  })
})
