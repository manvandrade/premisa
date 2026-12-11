export const ITEM_TYPES = ['BR', 'AR', 'DT', 'HR'] as const

export type ItemType = (typeof ITEM_TYPES)[number]

export type IdPrefixes = Record<ItemType, string>

export const DEFAULT_ID_PREFIXES: IdPrefixes = {
  BR: 'BR',
  AR: 'AR',
  DT: 'DT',
  HR: 'HR',
}

const PREFIX_PATTERN = /^[A-Z]{2,4}$/

export function readIdPrefixes(config: Record<string, unknown> | undefined): IdPrefixes {
  const raw = config?.idPrefixes
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_ID_PREFIXES }
  const record = raw as Record<string, unknown>
  const next: IdPrefixes = { ...DEFAULT_ID_PREFIXES }
  for (const type of ITEM_TYPES) {
    const value = record[type]
    if (typeof value !== 'string') continue
    const prefix = value.trim().toUpperCase()
    if (PREFIX_PATTERN.test(prefix)) next[type] = prefix
  }
  return next
}

export function normalizeIdPrefixes(input: IdPrefixes): IdPrefixes | undefined {
  const next = {} as IdPrefixes
  for (const type of ITEM_TYPES) {
    const prefix = input[type].trim().toUpperCase()
    if (!PREFIX_PATTERN.test(prefix)) return undefined
    next[type] = prefix
  }
  if (new Set(Object.values(next)).size !== ITEM_TYPES.length) return undefined
  return next
}
