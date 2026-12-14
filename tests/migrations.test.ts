import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { formatMigrations, getProjectFormat, migrateProject } from '../src/core/migrations'
import { itemsDir, itemFile, configFile, backupsDir, gitignoreFile } from '../src/core/paths'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = 'src/cli/index.ts'

function copyProject(): string {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-migrate-')), 'project')
  cpSync(path.join(fixtures, 'test-project'), dir, { recursive: true })
  return dir
}

function itemBytes(root: string): Map<string, Buffer> {
  const dir = itemsDir(root)
  return new Map(readdirSync(dir).filter((name) => name.endsWith('.md')).map((name) => [name, readFileSync(path.join(dir, name))]))
}

function premisa(args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', cli, ...args], {
    cwd: repo,
    encoding: 'utf8',
    timeout: 30_000,
  })
}

describe('migrateProject', () => {
  it('migrates a project without format_version and keeps every item byte for byte', () => {
    const root = copyProject()
    const config = configFile(root)
    const original = `# cabecera
${readFileSync(config, 'utf8')}# pie
`
    writeFileSync(config, original)
    const items = itemBytes(root)

    const result = migrateProject(root)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.from).toBe(0)
    expect(result.to).toBe(1)
    expect(result.applied.map((step) => step.description)).toEqual([
      'Agrega format_version: 1 y crea .premisa/.gitignore si no existe',
    ])
    expect(result.backup).toMatch(/^\.premisa\/\.backups\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-format-0$/)
    const text = readFileSync(config, 'utf8')
    expect(text).toContain('# cabecera')
    expect(text).toContain('# pie')
    expect(text.indexOf('layers:')).toBeLessThan(text.indexOf('format_version:'))
    expect(text).toContain('format_version: 1')
    expect(readFileSync(gitignoreFile(root), 'utf8')).toBe('.backups/\n')
    for (const [name, bytes] of items) {
      expect(readFileSync(path.join(itemsDir(root), name)).equals(bytes)).toBe(true)
    }
    expect(readFileSync(path.join(root, result.backup!, 'config.yml'), 'utf8')).toBe(original)
  })

  it('leaves an existing .premisa/.gitignore untouched', () => {
    const root = copyProject()
    writeFileSync(gitignoreFile(root), 'keep\n')
    expect(migrateProject(root).ok).toBe(true)
    expect(readFileSync(gitignoreFile(root), 'utf8')).toBe('keep\n')
  })

  it('is idempotent when run twice', () => {
    const root = copyProject()
    const first = migrateProject(root)
    expect(first.ok).toBe(true)
    if (!first.ok) return
    const config = readFileSync(configFile(root))
    const items = itemBytes(root)
    const backups = readdirSync(backupsDir(root))

    const second = migrateProject(root)
    expect(second).toMatchObject({ ok: true, from: 1, to: 1, applied: [], dryRun: false })
    expect(readFileSync(configFile(root)).equals(config)).toBe(true)
    expect(readdirSync(backupsDir(root))).toEqual(backups)
    for (const [name, bytes] of items) {
      expect(readFileSync(path.join(itemsDir(root), name)).equals(bytes)).toBe(true)
    }

    formatMigrations[0]?.migrate(root)
    expect(readFileSync(configFile(root)).equals(config)).toBe(true)
  })

  it('does not write on --dry-run', () => {
    const root = copyProject()
    const before = itemBytes(root)
    const config = readFileSync(configFile(root))

    const result = migrateProject(root, { dryRun: true })

    expect(result).toMatchObject({ ok: true, from: 0, to: 1, dryRun: true })
    if (!result.ok) return
    expect(result.backup).toBeUndefined()
    expect(result.applied).toHaveLength(1)
    expect(existsSync(backupsDir(root))).toBe(false)
    expect(existsSync(gitignoreFile(root))).toBe(false)
    expect(readFileSync(configFile(root)).equals(config)).toBe(true)
    for (const [name, bytes] of before) {
      expect(readFileSync(path.join(itemsDir(root), name)).equals(bytes)).toBe(true)
    }
  })

  it('refuses a newer format without writing', () => {
    const root = copyProject()
    const file = configFile(root)
    const original = 'format_version: 2\nlayers: []\n'
    writeFileSync(file, original)

    const result = migrateProject(root)

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe('newer')
    expect(result.message).toBe('Este proyecto usa el formato 2 y tu Premisa soporta hasta 1. Actualiza Premisa.')
    expect(readFileSync(file, 'utf8')).toBe(original)
    expect(existsSync(backupsDir(root))).toBe(false)
  })

  it('keeps the backup and does not set format_version when a migration throws', () => {
    const root = path.join(mkdtempSync(path.join(tmpdir(), 'premisa-migrate-fail-')), 'project')
    mkdirSync(itemsDir(root), { recursive: true })
    const item = itemFile(root, 'BR-001')
    writeFileSync(item, '---\nid: BR-001\n---\n')
    writeFileSync(configFile(root), '42\n')
    const before = readFileSync(item)

    const result = migrateProject(root)

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe('migration-failed')
    expect(result.failed).toMatchObject({ from: 0, to: 1 })
    expect(result.message).toContain('0 → 1')
    expect(result.message).toContain('config.yml no es un mapa')
    expect(result.message).toContain('reemplaza .premisa/')
    expect(result.backup).toMatch(/^\.premisa\/\.backups\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-format-0$/)
    expect(readFileSync(configFile(root), 'utf8')).toBe('42\n')
    expect(readFileSync(path.join(root, result.backup!, 'config.yml'), 'utf8')).toBe('42\n')
    expect(readFileSync(item).equals(before)).toBe(true)
    expect(existsSync(gitignoreFile(root))).toBe(false)
    expect(getProjectFormat(root)).toMatchObject({ ok: true, version: 0, state: 'behind' })
  })
})

describe('premisa migrate and check', () => {
  it('prints the dry run and then updates in a few lines', () => {
    const root = copyProject()
    const preview = premisa(['migrate', root, '--dry-run'])
    expect(preview.status).toBe(0)
    expect(preview.stdout).toContain('Se actualizaría del formato 0 al 1. No se escribió nada.')
    expect(existsSync(backupsDir(root))).toBe(false)

    const applied = premisa(['migrate', root])
    expect(applied.status).toBe(0)
    expect(applied.stdout).toContain('Proyecto actualizado del formato 0 al 1. Respaldo en .premisa/.backups/')

    const again = premisa(['migrate', root])
    expect(again.status).toBe(0)
    expect(again.stdout).toContain('El proyecto ya está en el formato 1.')
  }, 60_000)

  it('warns on check when the format is behind and exits 1 when it is newer', () => {
    const behind = copyProject()
    const broken = itemFile(behind, 'HR-004')
    if (existsSync(broken)) writeFileSync(broken, readFileSync(broken, 'utf8').replace(/when:.*/, 'when: tarea'))
    const warned = premisa(['check', behind])
    expect(warned.status).toBe(0)
    expect(warned.stdout).toContain('Corre premisa migrate para actualizarlo.')
    expect(existsSync(backupsDir(behind))).toBe(false)
    expect(readFileSync(configFile(behind), 'utf8')).not.toContain('format_version')

    const newer = copyProject()
    const file = configFile(newer)
    const original = readFileSync(file, 'utf8')
    writeFileSync(file, 'format_version: 2\n' + original)
    const refused = premisa(['check', newer])
    expect(refused.status).toBe(1)
    expect(refused.stdout).toContain('Este proyecto usa el formato 2 y tu Premisa soporta hasta 1. Actualiza Premisa.')
    expect(readFileSync(file, 'utf8')).toBe('format_version: 2\n' + original)
  }, 60_000)

  it('migrates on export and refuses a newer project', () => {
    const root = copyProject()
    const broken = itemFile(root, 'HR-004')
    if (existsSync(broken)) writeFileSync(broken, readFileSync(broken, 'utf8').replace(/when:.*/, 'when: tarea'))
    const exported = premisa(['export', 'agents', root])
    expect(exported.status).toBe(0)
    expect(exported.stdout).toContain('Proyecto actualizado del formato 0 al 1. Respaldo en .premisa/.backups/')

    const newer = copyProject()
    const file = configFile(newer)
    const original = readFileSync(file)
    writeFileSync(file, 'format_version: 3\n' + original)
    const refused = premisa(['export', 'agents', newer])
    expect(refused.status).toBe(1)
    expect(refused.stdout).toContain('Actualiza Premisa.')
    expect(readFileSync(file).equals(Buffer.from('format_version: 3\n' + original))).toBe(true)
    expect(existsSync(backupsDir(newer))).toBe(false)
  }, 60_000)
})
