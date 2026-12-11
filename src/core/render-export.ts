import { END_MARKER, START_MARKER, mergePremisaBlock, type MergeBlockResult } from './premisa-block'

export const EXPORT_DOCS = ['constitution', 'brief', 'agents'] as const

export type ExportDoc = (typeof EXPORT_DOCS)[number]

export type ExportItem = {
  id: string
  type: 'BR' | 'AR' | 'DT' | 'HR'
  status: 'propuesto' | 'confirmado'
  title: string
  when?: string
  then?: string
  layer?: string
  stance?: 'usar' | 'evitar'
  command?: string
  fields?: { name: string }[]
}

export const EXPORT_PATHS: Record<ExportDoc, string> = {
  constitution: '.specify/memory/constitution.md',
  brief: '.context/brief.md',
  agents: 'AGENTS.md',
}

const FILE_TITLE: Record<ExportDoc, string> = {
  constitution: 'Constitution',
  brief: 'Brief',
  agents: 'Instrucciones para agentes',
}

const MOMENT: Record<string, string> = {
  commit: 'Antes de cada commit',
  tarea: 'Antes de dar una tarea por terminada',
  merge: 'Antes de cada merge',
}

const SECTIONS: Record<ExportDoc, Array<{ title: string; type: ExportItem['type'] }>> = {
  constitution: [
    { title: 'Arquitectura', type: 'AR' },
    { title: 'Calidad', type: 'HR' },
  ],
  agents: [
    { title: 'Arquitectura', type: 'AR' },
    { title: 'Calidad', type: 'HR' },
  ],
  brief: [
    { title: 'Negocio', type: 'BR' },
    { title: 'Estructuras', type: 'DT' },
  ],
}

export function itemsForExport(items: readonly ExportItem[], includeProposed: boolean): ExportItem[] {
  return items
    .filter((item) => item.status === 'confirmado' || (includeProposed && item.status === 'propuesto'))
    .slice()
    .sort((left, right) => compareIds(left.id, right.id))
}

export function exportItemCount(doc: ExportDoc, items: readonly ExportItem[]): number {
  const types = new Set(SECTIONS[doc].map((section) => section.type))
  return items.filter((item) => types.has(item.type)).length
}

export function renderExportBlock(doc: ExportDoc, items: readonly ExportItem[], includeProposed: boolean): string {
  const selected = itemsForExport(items, includeProposed)
  const lines = [START_MARKER, '']
  const sections = SECTIONS[doc]
    .map((section) => ({
      title: section.title,
      lines: selected.filter((item) => item.type === section.type).map(bullet),
    }))
    .filter((section) => section.lines.length > 0)

  if (sections.length === 0) {
    lines.push(includeProposed ? 'Sin ítems para exportar todavía' : 'Sin ítems confirmados todavía')
  } else {
    sections.forEach((section, index) => {
      if (index > 0) lines.push('')
      lines.push(`## ${section.title}`, ...section.lines)
    })
  }

  lines.push('', END_MARKER)
  return `${lines.join('\n')}\n`
}

export function renderExportFile(
  doc: ExportDoc,
  items: readonly ExportItem[],
  existing: string | null,
  includeProposed: boolean,
): MergeBlockResult {
  const merged = mergePremisaBlock(existing, renderExportBlock(doc, items, includeProposed))
  if (!merged.ok) return merged
  if (existing === null || existing.length === 0) {
    return { ok: true, content: `# ${FILE_TITLE[doc]}\n\n${merged.content}` }
  }
  return merged
}

export function markerInExportItem(item: ExportItem): boolean {
  const text = [
    item.title,
    item.then,
    item.command,
    item.layer,
    item.when,
    ...(item.fields ?? []).map((field) => field.name),
  ].join('\n')
  return text.includes(START_MARKER) || text.includes(END_MARKER)
}

function bullet(item: ExportItem): string {
  const text =
    item.type === 'AR'
      ? architectureLine(item)
      : item.type === 'HR'
        ? qualityLine(item)
        : item.type === 'BR'
          ? businessLine(item)
          : dataLine(item)
  return `- [${item.id}] ${text}`
}

function architectureLine(item: ExportItem): string {
  if (item.layer) return sentence(`${item.layer}: ${lowerFirst(item.title)}`)
  if (item.stance === 'usar') return sentence(`Usar ${lowerFirst(item.title)}`)
  if (item.stance === 'evitar') return sentence(`Evitar ${lowerFirst(item.title)}`)
  return sentence(item.title)
}

function qualityLine(item: ExportItem): string {
  const moment = MOMENT[item.when ?? ''] ?? item.when ?? ''
  const command = item.command ? `\`${item.command}\`` : ''
  const lead = [moment, command].filter((part) => part.length > 0).join(': ')
  const title = item.title.trim()
  return sentence(lead && title ? `${lead}. ${title}` : lead || title)
}

function businessLine(item: ExportItem): string {
  const then = item.then?.trim()
  return sentence(then ? `${item.title}: ${lowerFirst(then)}` : item.title)
}

function dataLine(item: ExportItem): string {
  const names = (item.fields ?? []).map((field) => field.name).filter((name) => name.length > 0)
  return sentence(names.length > 0 ? `${item.title}: ${names.join(', ')}` : item.title)
}

function sentence(text: string): string {
  const trimmed = text.trim()
  if (trimmed === '') return trimmed
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

function lowerFirst(text: string): string {
  if (text.length === 0) return text
  return text.charAt(0).toLocaleLowerCase('es') + text.slice(1)
}

function compareIds(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}
