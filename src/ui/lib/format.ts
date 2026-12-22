import { DEFAULT_LANGUAGE, type SupportedLanguage } from '../../core/i18n'
import { uiT } from '@/i18n'
import type { BoardItem } from '@/lib/types'

const hour = 60 * 60 * 1000
const day = 24 * hour

export function sourceLabel(source: string, compact = false, lang: SupportedLanguage = DEFAULT_LANGUAGE): string {
  const match = /^(?:sources\/)?(.+?)#L([1-9]\d*)$/.exec(source)
  if (!match) return source
  const file = match[1] ?? source
  const line = match[2] ?? ''
  return compact ? `${file} · ${uiT(lang, 'line.compact', { line })}` : `${file} · ${uiT(lang, 'line.full', { line })}`
}

export function relativeTime(iso: string, now = new Date(), lang: SupportedLanguage = DEFAULT_LANGUAGE): string {
  const then = new Date(iso)
  const delta = now.getTime() - then.getTime()
  if (!Number.isFinite(delta) || delta < 0) return ''
  if (delta < hour) return uiT(lang, 'time.underHour')
  if (delta < day) return uiT(lang, 'time.hours', { count: Math.max(1, Math.floor(delta / hour)) })

  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()
  const days = Math.round((startToday - startThen) / day)
  if (days <= 1) return uiT(lang, 'time.yesterday')
  return uiT(lang, 'time.days', { count: days })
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
