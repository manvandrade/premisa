import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { isMap, parse, parseDocument } from 'yaml'
import { backupsDir, backupsPath, configFile, gitignoreFile, gitignorePath, PROJECT_DIR, projectDir } from '../paths'
import { assertInsideProject } from '../project-path'
import { writeFileAtomic } from '../write-item'

/** Format this build of Premisa can read and write. */
export const CURRENT_FORMAT_VERSION = 1

/** Written at the project `.gitignore` so backups stay inside the project folder and out of git. */
export const CONTEXT_GITIGNORE = '.backups/\n'

/** One writer for `init`, `demo` and the format migration. npm pack drops every `.gitignore`. */
export function writeContextGitignore(contextDir: string): void {
  const dir = path.resolve(contextDir)
  const file = path.join(dir, '.gitignore')
  writeFileAtomic(assertInsideProject(path.dirname(dir), file), CONTEXT_GITIGNORE)
}

export type Migration = {
  from: number
  to: number
  description: string
  migrate: (root: string) => void
}

export type FormatState = 'behind' | 'current' | 'newer'

export type ProjectFormat =
  | { ok: true; version: number; state: FormatState; supported: number }
  | { ok: false; code: 'missing' | 'invalid' | 'invalid-version'; message: string }

export type FormatStatus = {
  version: number | null
  supported: number
  state: FormatState | 'invalid'
  migrated: boolean
  backup: string | null
}

export type AppliedMigration = { from: number; to: number; description: string }

export type MigrateResult =
  | { ok: true; from: number; to: number; applied: AppliedMigration[]; backup?: string; dryRun: boolean }
  | { ok: false; code: 'newer' | 'migration-failed' | 'invalid'; message: string; from?: number; failed?: AppliedMigration; backup?: string }

export const formatMigrations: readonly Migration[] = [
  {
    from: 0,
    to: 1,
    description: `Agrega format_version: 1 y crea ${gitignorePath()} si no existe`,
    migrate: migrate0to1,
  },
]

export function newerFormatMessage(version: number): string {
  return `Este proyecto usa el formato ${version} y tu Premisa soporta hasta ${CURRENT_FORMAT_VERSION}. Actualiza Premisa.`
}

export function behindFormatHint(version: number): string {
  return `Este proyecto usa el formato ${version}. Esta Premisa usa el ${CURRENT_FORMAT_VERSION}. Corre premisa migrate para actualizarlo.`
}

/** Missing `format_version` is format 0. A config that is not a map has no version key, so it is 0 too. */
export function getProjectFormat(root: string): ProjectFormat {
  const file = configFile(root)
  let raw: string
  try {
    raw = readFileSync(file, 'utf8')
  } catch {
    return { ok: false, code: 'missing', message: `Config not found: ${file}` }
  }

  let data: unknown
  try {
    data = parse(raw)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid config'
    return { ok: false, code: 'invalid', message }
  }

  const version = readFormatVersion(data)
  if (!version.ok) return version

  const state: FormatState =
    version.version < CURRENT_FORMAT_VERSION ? 'behind' : version.version > CURRENT_FORMAT_VERSION ? 'newer' : 'current'
  return { ok: true, version: version.version, state, supported: CURRENT_FORMAT_VERSION }
}

/** Format snapshot for the status response. Does not write. */
export function readFormatStatus(root: string): FormatStatus {
  const format = getProjectFormat(root)
  if (!format.ok) {
    return { version: null, supported: CURRENT_FORMAT_VERSION, state: 'invalid', migrated: false, backup: null }
  }
  return {
    version: format.version,
    supported: format.supported,
    state: format.state,
    migrated: false,
    backup: null,
  }
}

/**
 * Brings a project up to `CURRENT_FORMAT_VERSION` before the server or export uses it.
 * A missing project folder is left alone so init can create it. A newer project is refused.
 */
export function ensureCurrentFormat(root: string): { ok: true; status: FormatStatus; line?: string } | { ok: false; message: string } {
  const format = getProjectFormat(root)
  if (!format.ok) {
    if (format.code === 'invalid-version') return { ok: false, message: format.message }
    return { ok: true, status: readFormatStatus(root) }
  }
  if (format.state === 'newer') return { ok: false, message: newerFormatMessage(format.version) }
  if (format.state === 'current') return { ok: true, status: readFormatStatus(root) }

  const result = migrateProject(root)
  if (!result.ok) return { ok: false, message: result.message }
  const backup = result.backup ?? null
  return {
    ok: true,
    line: `Proyecto actualizado del formato ${result.from} al ${result.to}. Respaldo en ${backup}`,
    status: {
      version: result.to,
      supported: CURRENT_FORMAT_VERSION,
      state: 'current',
      migrated: true,
      backup,
    },
  }
}

export function migrateProject(root: string, options: { dryRun?: boolean } = {}): MigrateResult {
  const format = getProjectFormat(root)
  if (!format.ok) return { ok: false, code: 'invalid', message: format.message }
  if (format.state === 'current') {
    return { ok: true, from: format.version, to: format.version, applied: [], dryRun: options.dryRun === true }
  }
  if (format.state === 'newer') {
    return { ok: false, code: 'newer', message: newerFormatMessage(format.version), from: format.version }
  }

  const pending = planMigrations(format.version)
  if (!pending.ok) return { ok: false, code: 'invalid', message: pending.message, from: format.version }

  const dryRun = options.dryRun === true
  if (dryRun) {
    return { ok: true, from: format.version, to: CURRENT_FORMAT_VERSION, applied: describe(pending.steps), dryRun }
  }

  let backup: string
  try {
    backup = backupContext(root, format.version)
  } catch (error) {
    const cause = error instanceof Error ? error.message : 'falló'
    return { ok: false, code: 'migration-failed', message: `No se pudo crear el respaldo. ${cause} No se escribió nada.`, from: format.version }
  }
  const applied: AppliedMigration[] = []
  for (const step of pending.steps) {
    try {
      step.migrate(root)
      applied.push({ from: step.from, to: step.to, description: step.description })
    } catch (error) {
      const cause = error instanceof Error ? error.message : 'falló'
      return {
        ok: false,
        code: 'migration-failed',
        from: format.version,
        failed: { from: step.from, to: step.to, description: step.description },
        backup,
        message: `No se pudo aplicar la migración ${step.from} → ${step.to} (${step.description}). ${cause} El respaldo quedó en ${backup}. Para restaurar, reemplaza ${PROJECT_DIR}/ con esa copia y conserva ${backupsPath()}.`,
      }
    }
  }

  return { ok: true, from: format.version, to: CURRENT_FORMAT_VERSION, applied, backup, dryRun }
}

function migrate0to1(root: string): void {
  const file = configFile(root)
  const doc = parseDocument(readFileSync(file, 'utf8'))
  if (!isMap(doc.contents)) throw new Error('config.yml no es un mapa')

  let next: string | undefined
  if (doc.get('format_version') !== 1) {
    doc.set('format_version', 1)
    next = doc.toString()
  }

  if (!existsSync(gitignoreFile(root))) writeContextGitignore(projectDir(root))
  if (next !== undefined) writeFileAtomic(assertInsideProject(root, file), next)
}

function planMigrations(version: number): { ok: true; steps: Migration[] } | { ok: false; message: string } {
  const steps: Migration[] = []
  let current = version
  while (current < CURRENT_FORMAT_VERSION) {
    const step = formatMigrations.find((migration) => migration.from === current)
    if (!step || step.to !== current + 1) {
      return { ok: false, message: `No hay una migración desde el formato ${current}.` }
    }
    steps.push(step)
    current = step.to
  }
  return { ok: true, steps }
}

function describe(steps: readonly Migration[]): AppliedMigration[] {
  return steps.map((step) => ({ from: step.from, to: step.to, description: step.description }))
}

/**
 * Copies each entry of the project folder except `.backups` into the backup folder.
 * Copying the project folder into a child of itself is rejected by Node.
 */
function backupContext(root: string, version: number): string {
  const contextDir = projectDir(root)
  const backups = backupsDir(root)
  assertInsideProject(root, contextDir)
  assertInsideProject(root, backups)
  const dest = uniqueBackupDir(backups, version)
  mkdirSync(dest, { recursive: true })
  try {
    for (const entry of readdirSync(contextDir, { withFileTypes: true })) {
      if (entry.name === '.backups') continue
      cpSync(path.join(contextDir, entry.name), path.join(dest, entry.name), { recursive: true })
    }
  } catch (error) {
    rmSync(dest, { recursive: true, force: true })
    throw error
  }
  return path.relative(root, dest)
}

function uniqueBackupDir(backups: string, version: number): string {
  const stamp = formatStamp(new Date())
  let name = `${stamp}-format-${version}`
  let dest = path.join(backups, name)
  let suffix = 2
  while (existsSync(dest)) {
    dest = path.join(backups, `${name}-${suffix}`)
    suffix += 1
  }
  return dest
}

function formatStamp(date: Date): string {
  const part = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}T${part(date.getHours())}-${part(date.getMinutes())}-${part(date.getSeconds())}`
}

function readFormatVersion(data: unknown): { ok: true; version: number } | Extract<ProjectFormat, { ok: false }> {
  if (!isRecord(data) || !Object.prototype.hasOwnProperty.call(data, 'format_version')) {
    return { ok: true, version: 0 }
  }
  const value = data.format_version
  if (value === undefined || value === null) return { ok: true, version: 0 }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return { ok: false, code: 'invalid-version', message: 'format_version tiene que ser un entero mayor o igual que 0.' }
  }
  return { ok: true, version: value }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
