import { readFileSync } from 'node:fs'
import { isMap, isNode, parseDocument, type Document } from 'yaml'
import { configFile } from './paths'
import { sortByDestination } from './destinations'
import { loadConfig } from './config'
import { normalizeIdPrefixes, type IdPrefixes } from './id-prefixes'
import { containProjectPath } from './project-path'
import { writeFileAtomic } from './write-item'

export type SettingsInput = {
  name: string
  language: string
  layers: string[]
  /** Destination id → on/off, for the registered destinations. */
  destinations: Record<string, boolean>
  idPrefixes?: IdPrefixes
  /** Producto section of the brief. Empty removes it; undefined keeps the current one. */
  product?: string
}

export type SaveSettingsResult = { ok: true } | { ok: false; message: string }

export function saveSettings(root: string, input: SettingsInput): SaveSettingsResult {
  const language = input.language.trim()
  if (language.length === 0) return { ok: false, message: 'Invalid language' }
  const layers = input.layers.map((layer) => layer.trim())
  if (layers.some((layer) => layer.length === 0)) return { ok: false, message: 'Invalid layer' }

  const prefixes = input.idPrefixes ? normalizeIdPrefixes(input.idPrefixes) : undefined
  if (input.idPrefixes && !prefixes) return { ok: false, message: 'Invalid prefix' }

  return editConfig(root, (doc) => {
    const name = input.name.trim()
    if (name.length === 0) doc.delete('name')
    else doc.set('name', name)
    doc.set('language', language)
    doc.set('layers', layers)
    doc.set('destinations', mergeDestinations(plain(doc.get('destinations')), input.destinations))
    if (input.product !== undefined) {
      const product = input.product.replace(/\r\n/g, '\n').trim()
      if (product.length === 0) doc.delete('product')
      else doc.set('product', product)
    }
    if (prefixes) doc.set('idPrefixes', prefixes)
  })
}

/** Stores only the destination choice (Generar asks for it once); the rest of config.yml is kept. */
export function saveDestinations(root: string, destinations: Record<string, boolean>): SaveSettingsResult {
  return editConfig(root, (doc) => {
    doc.set('destinations', mergeDestinations(plain(doc.get('destinations')), destinations))
  })
}

/** Current destinations with the new values on top, in destination order (AGENTS.md first, Spec Kit last). */
export function mergeDestinations(current: unknown, destinations: Record<string, boolean>): Record<string, unknown> {
  const merged: Record<string, unknown> = {
    ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}),
    ...destinations,
  }
  return Object.fromEntries(sortByDestination(Object.entries(merged), ([name]) => name))
}

/** Collections come back as YAML nodes; scalars are already unwrapped. */
function plain(value: unknown): unknown {
  return isNode(value) ? value.toJSON() : value
}

function editConfig(root: string, edit: (doc: Document) => void): SaveSettingsResult {
  const loaded = loadConfig(root)
  if (!loaded.ok) return { ok: false, message: loaded.message }

  const file = configFile(root)
  let raw: string
  try {
    raw = readFileSync(file, 'utf8')
  } catch {
    return { ok: false, message: `Config not found: ${file}` }
  }

  const doc = parseDocument(raw)
  if (doc.errors.length > 0 || !isMap(doc.contents)) {
    return { ok: false, message: doc.errors[0]?.message ?? 'Invalid config' }
  }

  edit(doc)
  const safe = containProjectPath(root, file)
  if (!safe.ok) return { ok: false, message: safe.message }
  writeFileAtomic(safe.file, doc.toString())
  return { ok: true }
}
