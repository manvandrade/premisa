import { DEFAULT_SEVERITY, severityLabel } from '../../core/severity'
import type { BoardData, BoardItem, ItemType, RejectedItem, Scope } from './types'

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

/** Review notice for an item whose file does not declare severity. */
export function severityNotice(item: BoardItem): string | null {
  if (!item.severityMissing) return null
  return `Sin severity: se trata como ${severityLabel[DEFAULT_SEVERITY]}. Añade severity: must o should en el archivo.`
}

export function scopeText(scope: Scope | undefined): string | undefined {
  if (scope === undefined) return undefined
  return scope === 'global' ? 'Global' : scope.join(', ')
}

export const reviewTypeOrder: ItemType[] = ['AR', 'HR', 'BR', 'DT']

export const reviewTypeLabel: Record<ItemType, string> = {
  AR: 'Arquitectura',
  HR: 'Calidad',
  BR: 'Negocio',
  DT: 'Datos',
}

export function rowType(row: AttentionRow): ItemType | null {
  return row.item?.type ?? (/^([A-Z]{2})-/.exec(row.id)?.[1] as ItemType | undefined) ?? null
}

export function matchesQuery(row: AttentionRow, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return `${row.id} ${row.title}`.toLowerCase().includes(needle)
}

export function groupRows(rows: AttentionRow[]): { type: ItemType | null; rows: AttentionRow[] }[] {
  const groups = reviewTypeOrder.map((type) => ({ type: type as ItemType | null, rows: rows.filter((row) => rowType(row) === type) }))
  const other = rows.filter((row) => rowType(row) === null || !reviewTypeOrder.includes(rowType(row)!))
  if (other.length > 0) groups.push({ type: null, rows: other })
  return groups.filter((group) => group.rows.length > 0)
}

export function proposedSources(rows: AttentionRow[]): string[] {
  const files = rows.flatMap((row) => (row.tone === 'propuesto' && row.item ? [sourceFile(row.item).replace(/:\d+$/, '')] : []))
  return [...new Set(files)]
}
