import type { BoardData, BoardItem, ItemType, RejectedItem } from './types'

const typeSingular: Record<ItemType, string> = {
  BR: 'Regla de negocio',
  AR: 'Arquitectura',
  DT: 'Estructura de datos',
  HR: 'Regla de calidad',
}

export type AttentionRow = {
  id: string
  title: string
  tone: 'propuesto' | 'error'
  kind: string
  meta: string
  line: number
  message: string
  item?: BoardItem
}

export function attention(data: BoardData): AttentionRow[] {
  const rows: AttentionRow[] = []
  const issues = data.issues ?? []

  for (const item of data.items) {
    const itemIssues = issues.filter((issue) => issue.code !== 'missing-context' && issueItemId(issue.file) === item.id)
    if (itemIssues.length > 0) {
      const primary = itemIssues[0]!
      rows.push({
        id: item.id,
        title: item.title,
        tone: 'error',
        kind: typeSingular[item.type],
        meta: itemIssues.map((issue) => `${issue.message} · línea ${issue.line}`).join(' · '),
        line: primary.line,
        message: primary.message,
        item,
      })
    } else if (item.status === 'propuesto') {
      rows.push({
        id: item.id,
        title: item.title,
        tone: 'propuesto',
        kind: typeSingular[item.type],
        meta: `${typeSingular[item.type]} · ${sourceFile(item)}`,
        line: item.sourcePreview?.focus ?? 1,
        message: '',
        item,
      })
    }
  }

  for (const rejected of data.rejected ?? []) {
    rows.push({
      id: rejected.id,
      title: rejected.title,
      tone: 'error',
      kind: rejected.type ? typeSingular[rejected.type] : 'Archivo',
      meta: errorMeta(rejected),
      line: rejected.line,
      message: rejected.message,
    })
  }

  return rows.sort((left, right) => left.id.localeCompare(right.id))
}

export function reviewRowActions(row: AttentionRow): { confirm: boolean; edit: boolean; discard: boolean } {
  if (!row.item) return { confirm: false, edit: false, discard: false }
  return { confirm: row.tone === 'propuesto', edit: true, discard: true }
}

function issueItemId(file: string): string | null {
  return /([A-Z]{2}-\d{3})\.md$/.exec(file.replaceAll('\\', '/'))?.[1] ?? null
}

function sourceFile(item: BoardItem): string {
  return item.source.replace(/^sources\//, '').replace('#L', ':')
}

function errorMeta(rejected: RejectedItem): string {
  if (rejected.field === 'when' && rejected.value) return `${rejected.field}: ${rejected.value} no es válido · línea ${rejected.line}`
  return `${rejected.field}: ${rejected.message} · línea ${rejected.line}`
}
