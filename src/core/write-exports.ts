import { existsSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { defaultRegistry } from './adapters'
import { loadConfig } from './config'
import { exportLanguage } from './i18n'
import { configuredDestinations, findAdapter, type Destinations, type ExportAdapter, type ExportRegistry } from './export-registry'
import { expandExportIds, resolveExportAdapters, withOrphanAdapters } from './resolve-adapters'
import { loadContext } from './load-context'
import { itemToExport, itemsForExport, markerInExportItem, markerInText, renderExportFile, type ExportContext, type ExportItem } from './render-export'
import { writeFileAtomic } from './write-item'
import { readLock, removeLockFile, updateLock } from './export-lock'
import { configFile, lockFile } from './paths'
import { isOwnedExportPath } from './export-paths'
import { assertInsideProject, isAllowedProjectWrite, ProjectPathError, resolveContainedPath } from './project-path'

/** Adapter id → current file content, or null when the file does not exist. */
export type ExportFiles = Record<string, string | null>

export type WriteExportsResult =
  | { ok: true; written: string[] }
  | { ok: false; code: 'missing-context'; message: string }
  | { ok: false; code: 'unknown-export'; file: string; message: string }
  | { ok: false; code: 'destination-disabled'; file: string; message: string }
  | { ok: false; code: 'invalid-markers'; file: string; message: string }
  | { ok: false; code: 'marker-in-content'; id: string; itemFile: string; message: string }
  | { ok: false; code: 'escaped-path'; file: string; message: string }

export type DeleteOrphanResult =
  | { ok: true; deleted: string }
  | { ok: false; code: 'confirm-required' | 'not-orphan' | 'not-in-lock' | 'escaped-path'; message: string }

type ProjectExportState = {
  items: ExportItem[]
  destinations: Destinations
  context: ExportContext
  adapters: ExportAdapter[]
}

export function projectExportState(
  root: string,
  registry: ExportRegistry = defaultRegistry,
  includeProposed = true,
): ProjectExportState | { missing: true } {
  const loaded = loadContext(root)
  if (loaded.errors.some((error) => error.field === 'context')) return { missing: true }
  const config = loadConfig(root)
  const destinations = configuredDestinations(config.ok ? (config.config as Record<string, unknown>) : {}, registry)
  const items = loaded.items.map((entry) => itemToExport(entry.item, entry.body))
  const language = exportLanguage(config.ok ? config.config.language : undefined)
  const product = config.ok ? config.config.product?.trim() : undefined
  const context: ExportContext = {
    ...(product ? { product } : {}),
    speckit: destinations.speckit !== false,
    agents: destinations.agents !== false,
    language,
  }
  const resolved = resolveExportAdapters(registry, items, destinations, { includeProposed, language })
  const adapters = withOrphanAdapters(resolved, Object.keys(readLock(root).files), destinations, language)
  return { items, destinations, context, adapters }
}

export function readExportFiles(root: string, registry: ExportRegistry = defaultRegistry): ExportFiles {
  const state = projectExportState(root, registry, true)
  const adapters = 'missing' in state ? registry.adapters : state.adapters
  const files: ExportFiles = {}
  for (const adapter of adapters) {
    let file: string
    try {
      file = exportFilePath(root, adapter)
    } catch (error) {
      if (error instanceof ProjectPathError) {
        files[adapter.id] = null
        continue
      }
      throw error
    }
    files[adapter.id] = existsSync(file) ? readFileSync(file, 'utf8') : null
  }
  return files
}

export function writeExports(
  root: string,
  ids: readonly string[],
  includeProposed: boolean,
  registry: ExportRegistry = defaultRegistry,
): WriteExportsResult {
  const loaded = loadContext(root)
  if (loaded.errors.some((error) => error.field === 'context')) {
    return { ok: false, code: 'missing-context', message: 'Context not found' }
  }

  const config = loadConfig(root)
  const destinations = configuredDestinations(config.ok ? (config.config as Record<string, unknown>) : {}, registry)
  const language = exportLanguage(config.ok ? config.config.language : undefined)
  const items = loaded.items.map((entry) => itemToExport(entry.item, entry.body))
  const resolved = resolveExportAdapters(registry, items, destinations, { includeProposed, language })
  const adaptersForWrite = withOrphanAdapters(resolved, Object.keys(readLock(root).files), destinations, language)

  for (const id of ids) {
    if ((id === 'grok-build' || id === 'copilot') && destinations[id] !== true) {
      return { ok: false, code: 'destination-disabled', file: id, message: 'Destination is disabled in config.yml' }
    }
  }

  const expanded = expandExportIds(ids, adaptersForWrite)
  if (!expanded.ok) return { ok: false, code: 'unknown-export', file: expanded.unknown, message: 'Unknown export' }

  const requested: ExportAdapter[] = []
  for (const id of expanded.ids) {
    const adapter = adaptersForWrite.find((entry) => entry.id === id)
    if (!adapter) return { ok: false, code: 'unknown-export', file: id, message: 'Unknown export' }
    if (adapter.orphan) continue
    requested.push(adapter)
  }

  const disabled = requested.find((adapter) => destinations[adapter.destination] === false && !(adapter.alsoEnabledWith ?? []).some((id) => destinations[id] !== false))
  if (disabled) {
    return { ok: false, code: 'destination-disabled', file: disabled.id, message: 'Destination is disabled in config.yml' }
  }
  // Brief stays writable with AGENTS.md even when Spec Kit is off.
  const briefOff = requested.find((adapter) => adapter.id === 'brief' && destinations.speckit === false && destinations.agents === false)
  if (briefOff) {
    return { ok: false, code: 'destination-disabled', file: 'brief', message: 'Destination is disabled in config.yml' }
  }

  const entries = loaded.items.map((entry) => ({ file: entry.file, item: itemToExport(entry.item, entry.body) }))
  const tainted = entries.find(
    ({ item }) => !item.supersededBy && (includeProposed || item.status === 'confirmado') && markerInExportItem(item),
  )
  if (tainted) {
    return { ok: false, code: 'marker-in-content', id: tainted.item.id, itemFile: tainted.file, message: 'Item contains premisa markers' }
  }

  const product = config.ok ? config.config.product?.trim() : undefined
  if (markerInText(product)) {
    return { ok: false, code: 'marker-in-content', id: 'product', itemFile: configFile(root), message: 'Product contains premisa markers' }
  }
  const context: ExportContext = {
    ...(product ? { product } : {}),
    speckit: destinations.speckit !== false,
    agents: destinations.agents !== false,
    language,
  }
  const adapters = withBriefCompanion(requested, registry, destinations, items, includeProposed)

  const existing = readExportFiles(root, registry)
  const next = new Map<string, string>()
  for (const adapter of adapters) {
    const rendered = renderExportFile(adapter, items, existing[adapter.id] ?? null, includeProposed, context)
    if (!rendered.ok) {
      return { ok: false, code: 'invalid-markers', file: adapter.id, message: 'Premisa markers are invalid' }
    }
    next.set(adapter.id, rendered.content)
  }

  const declared = new Set([...registry.adapters, ...adaptersForWrite].map((adapter) => adapter.path))
  const targets = new Map<string, string>()
  try {
    for (const adapter of adapters) {
      if (!canWriteExport(adapter.path, declared)) {
        return { ok: false, code: 'escaped-path', file: adapter.id, message: 'Path escaped the project' }
      }
      targets.set(adapter.id, exportFilePath(root, adapter))
    }
    assertInsideProject(root, lockFile(root))
  } catch (error) {
    if (error instanceof ProjectPathError) {
      const failed = adapters.find((adapter) => !targets.has(adapter.id))
      return { ok: false, code: 'escaped-path', file: failed?.id ?? 'premisa.lock', message: error.message }
    }
    throw error
  }

  const written: string[] = []
  for (const adapter of adapters) {
    const content = next.get(adapter.id)
    if (content === undefined || content === existing[adapter.id]) continue
    const file = targets.get(adapter.id)
    if (file === undefined) return { ok: false, code: 'escaped-path', file: adapter.id, message: 'Path escaped the project' }
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileAtomic(file, content)
    written.push(adapter.id)
  }
  updateLock(
    root,
    Object.fromEntries(adapters.map((adapter) => [adapter.path, next.get(adapter.id)!])),
    [...registry.adapters.map((adapter) => adapter.path), ...adaptersForWrite.map((adapter) => adapter.path)],
  )
  return { ok: true, written }
}

export function deleteOrphanExport(root: string, relativePath: string, options: { confirm: boolean }): DeleteOrphanResult {
  if (!options.confirm) return { ok: false, code: 'confirm-required', message: 'Confirm the delete' }
  if (!isOwnedExportPath(relativePath) && relativePath !== '.cursor/rules/premisa.mdc') {
    return { ok: false, code: 'not-orphan', message: 'Not a Premisa path file' }
  }
  const lock = readLock(root)
  if (lock.files[relativePath] === undefined) return { ok: false, code: 'not-in-lock', message: 'File is not in premisa.lock' }

  const state = projectExportState(root, defaultRegistry, true)
  if ('missing' in state) return { ok: false, code: 'not-orphan', message: 'Context not found' }
  const current = state.adapters.find((adapter) => adapter.path === relativePath && adapter.orphan !== true)
  if (current) return { ok: false, code: 'not-orphan', message: 'File is still exported' }

  let file: string
  try {
    const resolved = resolveContainedPath(root, relativePath)
    if (!resolved.ok) return { ok: false, code: 'escaped-path', message: resolved.message }
    file = resolved.file
  } catch (error) {
    if (error instanceof ProjectPathError) return { ok: false, code: 'escaped-path', message: error.message }
    throw error
  }
  if (existsSync(file)) unlinkSync(file)
  removeLockFile(root, relativePath)
  return { ok: true, deleted: relativePath }
}

export function exportFilePath(root: string, adapter: ExportAdapter): string {
  const resolved = resolveContainedPath(root, adapter.path)
  if (!resolved.ok) throw new ProjectPathError(resolved.message)
  return resolved.file
}

function canWriteExport(relativePath: string, declared: ReadonlySet<string>): boolean {
  if (isAllowedProjectWrite(relativePath)) return true
  return declared.has(relativePath)
}

/**
 * AGENTS.md points at the brief when there are BR/AR/DT items (or Spec Kit is on).
 * Writing agents without the brief would leave that pointer dangling.
 */
function withBriefCompanion(
  requested: readonly ExportAdapter[],
  registry: ExportRegistry,
  destinations: Destinations,
  items: readonly ExportItem[],
  includeProposed: boolean,
): ExportAdapter[] {
  const adapters = [...requested]
  if (!requested.some((adapter) => adapter.id === 'agents')) return adapters
  if (adapters.some((adapter) => adapter.id === 'brief')) return adapters
  const brief = findAdapter(registry, 'brief')
  if (!brief) return adapters
  const briefOn = destinations.speckit !== false || destinations.agents !== false
  if (!briefOn) return adapters
  if (!itemsForExport(items, includeProposed).some((item) => item.type === 'BR' || item.type === 'AR' || item.type === 'DT')) return adapters
  adapters.push(brief)
  return adapters
}
