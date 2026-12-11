import type { BoardItem } from '@/lib/types'

const hour = 60 * 60 * 1000
const day = 24 * hour

export function sourceLabel(source: string, compact = false): string {
  const match = /^(?:sources\/)?(.+?)#L([1-9]\d*)$/.exec(source)
  if (!match) return source
  const file = match[1] ?? source
  const line = match[2] ?? ''
  return compact ? `${file} · l. ${line}` : `${file} · línea ${line}`
}

export function relativeTime(iso: string, now = new Date()): string {
  const then = new Date(iso)
  const delta = now.getTime() - then.getTime()
  if (!Number.isFinite(delta) || delta < 0) return ''
  if (delta < hour) return 'hace menos de 1 h'
  if (delta < day) return `hace ${Math.max(1, Math.floor(delta / hour))} h`

  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()
  const days = Math.round((startToday - startThen) / day)
  if (days <= 1) return 'ayer'
  return `hace ${days} días`
}

export function changedThisWeek(items: { modifiedAt: string }[], now = Date.now()): number {
  return items.filter((item) => {
    const time = new Date(item.modifiedAt).getTime()
    return Number.isFinite(time) && now - time >= 0 && now - time < 7 * day
  }).length
}

export function matchesQuery(item: Pick<BoardItem, 'id' | 'title' | 'source' | 'when' | 'then' | 'layer'>, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase('es')
  if (needle.length === 0) return true
  return [item.id, item.title, item.source, item.when, item.then, item.layer].some((value) =>
    value?.toLocaleLowerCase('es').includes(needle),
  )
}

export function cardinalityLabel(value: string): string {
  return value.replace('-', ':')
}

export function missingContext(issues: { code: string }[] | undefined): boolean {
  return issues?.some((issue) => issue.code === 'missing-context') ?? false
}
