import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parse, stringify } from 'yaml'
import { sortByDestination } from './destinations'
import { loadConfig } from './config'
import { normalizeIdPrefixes, type IdPrefixes } from './id-prefixes'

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
  const loaded = loadConfig(root)
  if (!loaded.ok) return { ok: false, message: loaded.message }

  const language = input.language.trim()
  if (language.length === 0) return { ok: false, message: 'Invalid language' }
  const layers = input.layers.map((layer) => layer.trim())
  if (layers.some((layer) => layer.length === 0)) return { ok: false, message: 'Invalid layer' }

  const file = path.join(root, '.context', 'config.yml')
  const data = parse(readFileSync(file, 'utf8'))
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, message: 'Invalid config' }

  const next = data as Record<string, unknown>
  const name = input.name.trim()
  if (name.length === 0) delete next.name
  else next.name = name
  next.language = language
  next.layers = layers
  const current = next.destinations
  const merged: Record<string, unknown> = {
    ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}),
    ...input.destinations,
  }
  next.destinations = Object.fromEntries(sortByDestination(Object.entries(merged), ([name]) => name))
  if (input.product !== undefined) {
    const product = input.product.replace(/\r\n/g, '\n').trim()
    if (product.length === 0) delete next.product
    else next.product = product
  }
  if (input.idPrefixes) {
    const prefixes = normalizeIdPrefixes(input.idPrefixes)
    if (!prefixes) return { ok: false, message: 'Invalid prefix' }
    next.idPrefixes = prefixes
  }
  writeFileSync(file, stringify(next))
  return { ok: true }
}
