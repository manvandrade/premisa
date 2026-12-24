import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { defaultRegistry } from './adapters'
import { loadConfig } from './config'
import { exportLanguage } from './i18n'
import { configuredDestinations, enabledAdapters, findAdapter, type Destinations, type ExportAdapter, type ExportRegistry } from './export-registry'
import { loadContext } from './load-context'
import { itemToExport, itemsForExport, markerInExportItem, markerInText, renderExportFile, type ExportContext, type ExportItem } from './render-export'
import { writeFileAtomic } from './write-item'
import { updateLock } from './export-lock'
import { configFile, lockFile } from './paths'
import { assertInsideProject, ProjectPathError, resolveContainedPath } from './project-path'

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

export function readExportFiles(root: string, registry: ExportRegistry = defaultRegistry): ExportFiles {
  const files: ExportFiles = {}
  for (const adapter of registry.adapters) {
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

  const requested: ExportAdapter[] = []
  for (const id of ids) {
    const adapter = findAdapter(registry, id)
    if (!adapter) return { ok: false, code: 'unknown-export', file: id, message: 'Unknown export' }
    requested.push(adapter)
  }

  // Ajustes decides which files premisa may write: refuse a disabled destination before touching anything.
  const config = loadConfig(root)
  const destinations = configuredDestinations(config.ok ? (config.config as Record<string, unknown>) : {}, registry)
  const enabled = enabledAdapters(registry, destinations)
  const disabled = requested.find((adapter) => !enabled.includes(adapter))
  if (disabled) {
    return { ok: false, code: 'destination-disabled', file: disabled.id, message: 'Destination is disabled in config.yml' }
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
    language: exportLanguage(config.ok ? config.config.language : undefined),
  }
  const items = entries.map((entry) => entry.item)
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

  const targets = new Map<string, string>()
  try {
    for (const adapter of adapters) targets.set(adapter.id, exportFilePath(root, adapter))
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
  // Every file asked for is now what premisa generates: record its block hash and ids.
  updateLock(
    root,
    Object.fromEntries(adapters.map((adapter) => [adapter.path, next.get(adapter.id)!])),
    registry.adapters.map((adapter) => adapter.path),
  )
  return { ok: true, written }
}

export function exportFilePath(root: string, adapter: ExportAdapter): string {
  const resolved = resolveContainedPath(root, adapter.path)
  if (!resolved.ok) throw new ProjectPathError(resolved.message)
  return resolved.file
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
  if (!brief || !enabledAdapters(registry, destinations).includes(brief)) return adapters
  if (!itemsForExport(items, includeProposed).some((item) => item.type === 'BR' || item.type === 'AR' || item.type === 'DT')) return adapters
  adapters.push(brief)
  return adapters
}
