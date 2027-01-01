import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { confirmedOverlaps, loadConfig, loadContext } from '../src/core/index'
import { CONTEXT_GITIGNORE, CURRENT_FORMAT_VERSION } from '../src/core/migrations'
import { configFile, gitignoreFile } from '../src/core/paths'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tsx = path.join(projectRoot, 'node_modules', '.bin', 'tsx')
const cli = path.join(projectRoot, 'src', 'cli', 'index.ts')

function emptyDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'premisa-demo-'))
}

function premisa(args: string[], cwd: string) {
  return spawnSync(tsx, [cli, ...args], { cwd, encoding: 'utf8' })
}

describe('premisa demo', () => {
  it('creates an example that check accepts, from a cwd that is not the repo', () => {
    const cwd = emptyDir()
    const parent = emptyDir()
    const dir = path.join(parent, 'tienda')

    const created = premisa(['demo', dir], cwd)

    expect(created.status, created.stdout + created.stderr).toBe(0)
    expect(created.stdout.trim()).toBe(`cd ${dir} && npx @premisa/cli\n(or "premisa", if you installed it with npm i -g @premisa/cli)`)

    const config = loadConfig(dir)
    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.config.format_version).toBe(CURRENT_FORMAT_VERSION)
    expect(config.config.language).toBe('en')

    const loaded = loadContext(dir)
    expect(loaded.errors).toEqual([])
    expect(loaded.items).toHaveLength(11)
    expect(existsSync(path.join(dir, '.premisa', 'items', 'BR-004.md'))).toBe(true)
    expect(existsSync(path.join(dir, '.premisa', 'sources', 'extended-window-proposal.md'))).toBe(true)
    const proposed = loaded.items.find((entry) => entry.item.id === 'BR-004')
    expect(proposed?.item).toMatchObject({
      type: 'BR',
      status: 'propuesto',
      source: 'sources/extended-window-proposal.md#L7',
    })
    const flow = loaded.items.filter((entry) => entry.item.type === 'BR' && entry.item.flow === 'return')
    expect(flow.length).toBeGreaterThanOrEqual(3)
    expect(loaded.items.filter((entry) => entry.item.type === 'DT')).toHaveLength(2)
    expect(loaded.items.filter((entry) => entry.item.type === 'HR')).toHaveLength(2)
    expect(loaded.items.some((entry) => entry.item.type === 'AR' && entry.item.stance === 'evitar')).toBe(true)
    const layers = new Set(config.config.layers)
    for (const entry of loaded.items) {
      if (entry.item.type === 'AR' && entry.item.layer !== undefined) expect(layers.has(entry.item.layer)).toBe(true)
    }
    const statuses = new Set(loaded.items.map((entry) => entry.item.status))
    expect(statuses.has('propuesto')).toBe(true)
    expect(statuses.has('confirmado')).toBe(true)
    expect(readFileSync(gitignoreFile(dir), 'utf8')).toBe(CONTEXT_GITIGNORE)

    expect(existsSync(path.join(dir, 'package.json'))).toBe(true)
    expect(JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))).toEqual({ scripts: { test: 'vitest run' } })

    const checked = premisa(['check', dir], cwd)
    expect(checked.status, checked.stdout + checked.stderr).toBe(0)
    expect(checked.stdout).toBe(
      `${path.join(dir, '.premisa', 'items', 'HR-002.md')}:9: hr-script: HR-002 runs npm run typecheck, but package.json has no typecheck script\n`,
    )
  })

  it('defaults to ./premisa-demo', () => {
    const cwd = emptyDir()
    const created = premisa(['demo'], cwd)

    expect(created.status, created.stdout + created.stderr).toBe(0)
    expect(created.stdout.trim()).toBe('cd ./premisa-demo && npx @premisa/cli\n(or "premisa", if you installed it with npm i -g @premisa/cli)')
    expect(existsSync(configFile(path.join(cwd, 'premisa-demo')))).toBe(true)
    const config = loadConfig(path.join(cwd, 'premisa-demo'))
    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.config.language).toBe('en')
  })

  it('copies the Spanish demo when --lang es', () => {
    const cwd = emptyDir()
    const dir = path.join(cwd, 'returns-es')
    const created = premisa(['demo', dir, '--lang', 'es'], cwd)

    expect(created.status, created.stdout + created.stderr).toBe(0)
    expect(created.stdout.trim()).toBe(`cd ${dir} && npx @premisa/cli\n(o "premisa", si lo instalaste con npm i -g @premisa/cli)`)

    const config = loadConfig(dir)
    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.config.language).toBe('es')
    expect(existsSync(path.join(dir, '.premisa', 'sources', 'propuesta-plazo-extendido.md'))).toBe(true)
    expect(existsSync(path.join(dir, 'package.json'))).toBe(true)
  })

  it('copies the English demo when --lang en', () => {
    const cwd = emptyDir()
    const dir = path.join(cwd, 'returns-en')
    const created = premisa(['demo', dir, '--lang', 'en'], cwd)

    expect(created.status, created.stdout + created.stderr).toBe(0)
    expect(created.stdout.trim()).toBe(`cd ${dir} && npx @premisa/cli\n(or "premisa", if you installed it with npm i -g @premisa/cli)`)

    const config = loadConfig(dir)
    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.config.language).toBe('en')

    const loaded = loadContext(dir)
    expect(loaded.errors).toEqual([])
    expect(loaded.items).toHaveLength(11)
    expect(existsSync(path.join(dir, '.premisa', 'items', 'BR-004.md'))).toBe(true)
    expect(existsSync(path.join(dir, '.premisa', 'sources', 'extended-window-proposal.md'))).toBe(true)
    expect(existsSync(path.join(dir, 'package.json'))).toBe(true)
  })

  it('exits 1 when the directory is not empty and writes nothing', () => {
    const dir = emptyDir()
    writeFileSync(path.join(dir, 'keep.txt'), 'keep\n')
    const before = readdirSync(dir)

    const result = premisa(['demo', dir], dir)

    expect(result.status).toBe(1)
    expect(result.stdout).toContain('not empty')
    expect(result.stdout).toContain('Nothing was written')
    expect(readdirSync(dir)).toEqual(before)
    expect(readFileSync(path.join(dir, 'keep.txt'), 'utf8')).toBe('keep\n')
    expect(existsSync(path.join(dir, '.premisa'))).toBe(false)
  })

  it('fills an empty directory', () => {
    const dir = emptyDir()
    mkdirSync(dir, { recursive: true })

    const created = premisa(['demo', dir], dir)

    expect(created.status, created.stdout + created.stderr).toBe(0)
    expect(existsSync(configFile(dir))).toBe(true)
  })
})

describe('npm pack', () => {
  it('lists the demo template in npm pack --dry-run', () => {
    // prepack rebuilds dist. Skip it here so the compiled-cli test can keep asserting that dist was not rewritten.
    const result = spawnSync('npm', ['pack', '--dry-run', '--ignore-scripts'], {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 60_000,
    })

    expect(result.status, result.stderr || result.stdout).toBe(0)
    const listing = `${result.stdout}\n${result.stderr}`
    expect(listing).toContain('templates/demo/.premisa/config.yml')
    expect(listing).toContain('templates/demo/.premisa/items/BR-001.md')
    expect(listing).toContain('templates/demo/.premisa/items/BR-004.md')
    expect(listing).toContain('templates/demo/.premisa/sources/notas-devoluciones.md')
    expect(listing).toContain('templates/demo/.premisa/sources/propuesta-plazo-extendido.md')
    expect(listing).toContain('templates/demo-en/.premisa/config.yml')
    expect(listing).toContain('templates/demo-en/.premisa/items/BR-001.md')
    expect(listing).toContain('templates/demo-en/.premisa/items/BR-004.md')
    expect(listing).toContain('templates/demo-en/.premisa/sources/notes-returns.md')
    expect(listing).toContain('templates/demo-en/.premisa/sources/extended-window-proposal.md')
    expect(listing).toContain('templates/demo/package.json')
    expect(listing).toContain('templates/demo-en/package.json')
  })

  it('packs, extracts and creates a demo that check accepts', () => {
    const scratch = emptyDir()
    const source = path.join(scratch, 'source')
    const packDir = path.join(scratch, 'pack')
    const extractDir = path.join(scratch, 'extract')
    const demoDir = path.join(scratch, 'demo')
    mkdirSync(packDir)
    mkdirSync(extractDir)
    cpSync(projectRoot, source, {
      recursive: true,
      filter: (from) => {
        const relative = path.relative(projectRoot, from)
        if (relative === '') return true
        const top = relative.split(path.sep)[0]
        return top !== 'node_modules' && top !== 'dist' && top !== '.git'
      },
    })
    symlinkSync(path.join(projectRoot, 'node_modules'), path.join(source, 'node_modules'), 'dir')

    const packed = spawnSync('npm', ['pack', '--pack-destination', packDir], {
      cwd: source,
      encoding: 'utf8',
      timeout: 120_000,
    })
    expect(packed.status, packed.stderr || packed.stdout).toBe(0)
    const tarball = readdirSync(packDir).find((name) => name.endsWith('.tgz'))
    expect(tarball).toBeTruthy()

    const extracted = spawnSync('tar', ['-xzf', path.join(packDir, tarball!), '-C', extractDir], { encoding: 'utf8' })
    expect(extracted.status, extracted.stderr || extracted.stdout).toBe(0)
    const installed = path.join(extractDir, 'package')
    symlinkSync(path.join(projectRoot, 'node_modules'), path.join(installed, 'node_modules'), 'dir')
    const cli = path.join(installed, 'dist', 'cli', 'index.js')

    const created = spawnSync(process.execPath, [cli, 'demo', demoDir], { cwd: scratch, encoding: 'utf8' })
    expect(created.status, created.stdout + created.stderr).toBe(0)
    expect(readFileSync(path.join(demoDir, '.premisa', '.gitignore'), 'utf8')).toBe(CONTEXT_GITIGNORE)
    expect(readFileSync(path.join(demoDir, '.premisa', 'config.yml'), 'utf8')).toMatch(/^format_version: 1$/m)
    expect(readdirSync(path.join(demoDir, '.premisa', 'items')).filter((name) => name.endsWith('.md'))).toHaveLength(11)
    expect(existsSync(path.join(demoDir, '.premisa', 'items', 'BR-004.md'))).toBe(true)
    expect(existsSync(path.join(demoDir, '.premisa', 'sources', 'extended-window-proposal.md'))).toBe(true)

    const checked = spawnSync(process.execPath, [cli, 'check', demoDir], { cwd: scratch, encoding: 'utf8' })
    expect(checked.status, checked.stdout + checked.stderr).toBe(0)
  }, 120_000)
})
