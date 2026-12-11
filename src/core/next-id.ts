import type { ItemType } from './id-prefixes'

export type { ItemType } from './id-prefixes'

export type NextFreeIdCode = 'id-exhausted'

export type NextFreeIdResult = { ok: true; id: string } | { ok: false; code: NextFreeIdCode }

const LAST_ID = 999

export function nextFreeId(ids: readonly string[], type: ItemType, prefix: string = type): NextFreeIdResult {
  const tokens = [...new Set([type, prefix])]
  const pattern = new RegExp(`^(?:${tokens.join('|')})-(\\d{3})$`)
  let max = 0
  for (const id of ids) {
    const match = pattern.exec(id)
    if (!match) continue
    const value = Number(match[1])
    if (value > max) max = value
  }

  const next = max + 1
  if (next > LAST_ID) return { ok: false, code: 'id-exhausted' }
  return { ok: true, id: `${prefix}-${String(next).padStart(3, '0')}` }
}
