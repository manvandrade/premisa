const ITEM_TYPES = ['BR', 'AR', 'DT', 'HR'] as const

export type ItemType = (typeof ITEM_TYPES)[number]

export type NextFreeIdCode = 'id-exhausted'

export type NextFreeIdResult = { ok: true; id: string } | { ok: false; code: NextFreeIdCode }

const LAST_ID = 999

export function nextFreeId(ids: readonly string[], type: ItemType): NextFreeIdResult {
  const pattern = new RegExp(`^${type}-(\\d{3})$`)
  let max = 0
  for (const id of ids) {
    const match = pattern.exec(id)
    if (!match) continue
    const value = Number(match[1])
    if (value > max) max = value
  }

  const next = max + 1
  if (next > LAST_ID) return { ok: false, code: 'id-exhausted' }
  return { ok: true, id: `${type}-${String(next).padStart(3, '0')}` }
}
