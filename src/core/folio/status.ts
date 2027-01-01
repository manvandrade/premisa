import { isSuperseded, type Item } from '../item'

/** Warn and info findings apply only to live proposed or confirmed items. */
export function isLiveItem(item: Pick<Item, 'status' | 'superseded_by'>): boolean {
  if (item.status !== 'propuesto' && item.status !== 'confirmado') return false
  return !isSuperseded(item)
}

export function itemIdFromFile(file: string): string | undefined {
  return /([A-Z]{2,4}-\d{3})\.md$/.exec(file.replaceAll('\\', '/'))?.[1]
}
