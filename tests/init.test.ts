import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { configSchema } from '../src/core/index'
import { projectDir, itemsDir, sourcesDir, configFile, gitignoreFile } from '../src/core/paths'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tsx = path.join(projectRoot, 'node_modules', '.bin', 'tsx')
const cli = path.join(projectRoot, 'src', 'cli', 'index.ts')

function emptyDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'premisa-init-'))
}

function premisa(command: string, dir: string) {
  return spawnSync(tsx, [cli, command, dir], { encoding: 'utf8' })
}

describe('premisa init', () => {
  it('creates a valid context and check exits 0', () => {
    const dir = emptyDir()
    const created = premisa('init', dir)

    expect(created.status).toBe(0)
    expect(existsSync(itemsDir(dir))).toBe(true)
    expect(existsSync(sourcesDir(dir))).toBe(true)

    const config = configSchema.parse(parse(readFileSync(configFile(dir), 'utf8')))
    expect(config.layers).toEqual([])
    expect(config.format_version).toBe(1)
    expect(readFileSync(gitignoreFile(dir), 'utf8')).toBe('.backups/\n')

    const checked = premisa('check', dir)
    expect(checked.status).toBe(0)
    expect(checked.stdout).toBe('')
  })

  it('exits 1 and leaves an existing .premisa untouched', () => {
    const dir = emptyDir()
    const contextDir = projectDir(dir)
    mkdirSync(contextDir)
    writeFileSync(path.join(contextDir, 'marker.txt'), 'keep\n')
    const before = readdirSync(contextDir)

    const result = premisa('init', dir)

    expect(result.status).toBe(1)
    expect(result.stdout).toContain('.premisa already exists')
    expect(readdirSync(contextDir)).toEqual(before)
    expect(readFileSync(path.join(contextDir, 'marker.txt'), 'utf8')).toBe('keep\n')
    expect(existsSync(path.join(contextDir, 'items'))).toBe(false)
    expect(existsSync(path.join(contextDir, 'config.yml'))).toBe(false)
  })

  it('warns about .specify and AGENTS.md without importing them', () => {
    const dir = emptyDir()
    mkdirSync(path.join(dir, '.specify'))
    writeFileSync(path.join(dir, '.specify', 'memory.txt'), 'speckit\n')
    writeFileSync(path.join(dir, 'AGENTS.md'), '# keep\n')

    const result = premisa('init', dir)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Found .specify/; nothing was imported')
    expect(result.stdout).toContain('Found AGENTS.md; nothing was imported')
    expect(readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')).toBe('# keep\n')
    expect(readFileSync(path.join(dir, '.specify', 'memory.txt'), 'utf8')).toBe('speckit\n')
    expect(readdirSync(itemsDir(dir))).toEqual([])
  })
})
