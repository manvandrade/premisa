import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { Item } from './item'
import { loadContext } from './load-context'
import {
  EXPORT_DOCS,
  EXPORT_PATHS,
  markerInExportItem,
  renderExportFile,
  type ExportDoc,
  type ExportItem,
} from './render-export'
import { writeFileAtomic } from './write-item'

export type ExportFiles = Record<ExportDoc, string | null>

export type WriteExportsResult =
  | { ok: true; written: ExportDoc[] }
  | { ok: false; code: 'missing-context'; message: string }
  | { ok: false; code: 'invalid-markers'; file: ExportDoc; message: string }
  | { ok: false; code: 'marker-in-content'; id: string; message: string }

export function readExportFiles(root: string): ExportFiles {
  const files = {} as ExportFiles
  for (const doc of EXPORT_DOCS) {
    const file = exportFilePath(root, doc)
    files[doc] = existsSync(file) ? readFileSync(file, 'utf8') : null
  }
  return files
}

export function writeExports(root: string, docs: readonly ExportDoc[], includeProposed: boolean): WriteExportsResult {
  const loaded = loadContext(root)
  if (loaded.errors.some((error) => error.field === 'context')) {
    return { ok: false, code: 'missing-context', message: 'Context not found' }
  }

  const items = loaded.items.map((entry) => exportItemFrom(entry.item))
  const tainted = items.find((item) => (includeProposed || item.status === 'confirmado') && markerInExportItem(item))
  if (tainted) {
    return { ok: false, code: 'marker-in-content', id: tainted.id, message: 'Item contains premisa markers' }
  }

  const existing = readExportFiles(root)
  const next = new Map<ExportDoc, string>()
  for (const doc of docs) {
    const rendered = renderExportFile(doc, items, existing[doc], includeProposed)
    if (!rendered.ok) {
      return { ok: false, code: 'invalid-markers', file: doc, message: 'Premisa markers are invalid' }
    }
    next.set(doc, rendered.content)
  }

  const written: ExportDoc[] = []
  for (const doc of docs) {
    const content = next.get(doc)
    if (content === undefined || content === existing[doc]) continue
    const file = exportFilePath(root, doc)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileAtomic(file, content)
    written.push(doc)
  }
  return { ok: true, written }
}

function exportFilePath(root: string, doc: ExportDoc): string {
  const base = path.resolve(root)
  const resolved = path.resolve(base, EXPORT_PATHS[doc])
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new Error('Export path escaped the project')
  }
  return resolved
}

function exportItemFrom(item: Item): ExportItem {
  if (item.type === 'AR') {
    return { id: item.id, type: item.type, status: item.status, title: item.title, layer: item.layer, stance: item.stance }
  }
  if (item.type === 'HR') {
    return { id: item.id, type: item.type, status: item.status, title: item.title, command: item.command, when: item.when }
  }
  if (item.type === 'BR') {
    return { id: item.id, type: item.type, status: item.status, title: item.title, when: item.when, then: item.then }
  }
  return {
    id: item.id,
    type: item.type,
    status: item.status,
    title: item.title,
    fields: item.fields.map((field) => ({ name: field.name })),
  }
}
