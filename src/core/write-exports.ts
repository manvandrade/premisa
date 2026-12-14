import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { defaultRegistry } from './adapters'
import { loadConfig } from './config'
import { configuredDestinations, enabledAdapters, findAdapter, type ExportAdapter, type ExportRegistry } from './export-registry'
import { loadContext } from './load-context'
import { itemToExport, markerInExportItem, markerInText, renderExportFile, type ExportContext } from './render-export'
import { writeFileAtomic } from './write-item'
import { updateLock } from './export-lock'
import { configFile } from './paths'

/** Adapter id → current file content, or null when the file does not exist. */
export type ExportFiles = Record<string, string | null>

export type WriteExportsResult =
  | { ok: true; written: string[] }
  | { ok: false; code: 'missing-context'; message: string }
  | { ok: false; code: 'unknown-export'; file: string; message: string }
  | { ok: false; code: 'destination-disabled'; file: string; message: string }
  | { ok: false; code: 'invalid-markers'; file: string; message: string }
  | { ok: false; code: 'marker-in-content'; id: string; itemFile: string; message: string }

export function readExportFiles(root: string, registry: ExportRegistry = defaultRegistry): ExportFiles {
  const files: ExportFiles = {}
  for (const adapter of registry.adapters) {
    const file = exportFilePath(root, adapter)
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

  const adapters: ExportAdapter[] = []
  for (const id of ids) {
    const adapter = findAdapter(registry, id)
    if (!adapter) return { ok: false, code: 'unknown-export', file: id, message: 'Unknown export' }
    adapters.push(adapter)
  }

  // Ajustes decides which files premisa may write: refuse a disabled destination before touching anything.
  const config = loadConfig(root)
  const enabled = enabledAdapters(registry, configuredDestinations(config.ok ? (config.config as Record<string, unknown>) : {}, registry))
  const disabled = adapters.find((adapter) => !enabled.includes(adapter))
  if (disabled) {
    return { ok: false, code: 'destination-disabled', file: disabled.id, message: 'Destination is disabled in config.yml' }
  }

  const entries = loaded.items.map((entry) => ({ file: entry.file, item: itemToExport(entry.item, entry.body) }))
  const tainted = entries.find(({ item }) => (includeProposed || item.status === 'confirmado') && markerInExportItem(item))
  if (tainted) {
    return { ok: false, code: 'marker-in-content', id: tainted.item.id, itemFile: tainted.file, message: 'Item contains premisa markers' }
  }

  const product = config.ok ? config.config.product?.trim() : undefined
  if (markerInText(product)) {
    return { ok: false, code: 'marker-in-content', id: 'product', itemFile: configFile(root), message: 'Product contains premisa markers' }
  }
  const context: ExportContext = product ? { product } : {}

  const items = entries.map((entry) => entry.item)
  const existing = readExportFiles(root, registry)
  const next = new Map<string, string>()
  for (const adapter of adapters) {
    const rendered = renderExportFile(adapter, items, existing[adapter.id] ?? null, includeProposed, context)
    if (!rendered.ok) {
      return { ok: false, code: 'invalid-markers', file: adapter.id, message: 'Premisa markers are invalid' }
    }
    next.set(adapter.id, rendered.content)
  }

  const written: string[] = []
  for (const adapter of adapters) {
    const content = next.get(adapter.id)
    if (content === undefined || content === existing[adapter.id]) continue
    const file = exportFilePath(root, adapter)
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
  const base = path.resolve(root)
  const resolved = path.resolve(base, adapter.path)
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new Error('Export path escaped the project')
  }
  return resolved
}
