import type { Item } from './item'
import { END_MARKER, START_MARKER, mergePremisaBlock, type MergeBlockResult } from './premisa-block'

/** Ordered by destination: AGENTS.md first, Spec Kit last (see destinations.ts). */
export const EXPORT_DOCS = ['agents', 'constitution', 'brief'] as const

export type ExportDoc = (typeof EXPORT_DOCS)[number]

/** Destination (config.yml `destinations` key) each document belongs to. */
export const EXPORT_DOC_DESTINATION: Record<ExportDoc, 'agents' | 'speckit'> = {
  agents: 'agents',
  constitution: 'speckit',
  brief: 'speckit',
}

export type ExportItem = {
  id: string
  type: 'BR' | 'AR' | 'DT' | 'HR'
  status: 'propuesto' | 'confirmado'
  title: string
  source: string
  body: string
  when?: string
  then?: string
  appliesTo?: string[]
  flow?: string
  order?: number
  related?: string[]
  layer?: string
  kind?: 'capa' | 'patron'
  stance?: 'usar' | 'evitar'
  command?: string
  fields?: { name: string; type: string; rule?: string }[]
  relations?: { target: string; cardinality: string }[]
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

export function itemToExport(item: Item, body = ''): ExportItem {
  const common = {
    id: item.id,
    status: item.status,
    title: item.title,
    source: item.source,
    body: body.replace(/\r\n/g, '\n').trim(),
    ...(item.related !== undefined ? { related: item.related } : {}),
  }
  if (item.type === 'BR') {
    return {
      ...common,
      type: 'BR',
      when: item.when,
      then: item.then,
      ...(item.applies_to !== undefined ? { appliesTo: item.applies_to } : {}),
      ...(item.flow !== undefined ? { flow: item.flow } : {}),
      ...(item.order !== undefined ? { order: item.order } : {}),
    }
  }
  if (item.type === 'AR') {
    return {
      ...common,
      type: 'AR',
      ...(item.layer !== undefined ? { layer: item.layer } : {}),
      ...(item.kind !== undefined ? { kind: item.kind } : {}),
      ...(item.stance !== undefined ? { stance: item.stance } : {}),
    }
  }
  if (item.type === 'HR') {
    return { ...common, type: 'HR', command: item.command, when: item.when }
  }
  return {
    ...common,
    type: 'DT',
    fields: item.fields.map((field) => ({
      name: field.name,
      type: field.type,
      ...(field.rule !== undefined ? { rule: field.rule } : {}),
    })),
    ...(item.relations !== undefined
      ? { relations: item.relations.map((relation) => ({ target: relation.target, cardinality: relation.cardinality })) }
      : {}),
  }
}

export function renderItem(item: ExportItem): string[] {
  const lines = [`### ${item.id} ${item.title}`]
  if (item.type === 'BR') {
    if (item.when) lines.push(`- Si: ${item.when}`)
    if (item.then) lines.push(`- Entonces: ${item.then}`)
    if (item.appliesTo && item.appliesTo.length > 0) lines.push(`- Aplica a: ${item.appliesTo.join(', ')}`)
    if (item.flow) lines.push(`- Flujo: ${item.flow}`)
    if (item.order !== undefined) lines.push(`- Orden: ${item.order}`)
  } else if (item.type === 'AR') {
    if (item.layer) lines.push(`- Capa: ${item.layer}`)
    if (item.kind) lines.push(`- kind: ${item.kind}`)
    if (item.stance) lines.push(`- stance: ${item.stance}`)
  } else if (item.type === 'DT') {
    if (item.fields && item.fields.length > 0) {
      lines.push('- Campos:')
      for (const field of item.fields) {
        const rule = field.rule ? ` — ${field.rule}` : ''
        lines.push(`  - ${field.name}: ${field.type}${rule}`)
      }
    }
    if (item.relations && item.relations.length > 0) {
      lines.push(`- Relaciones: ${item.relations.map((relation) => `${relation.target} (${relation.cardinality})`).join(', ')}`)
    }
  } else {
    if (item.command) lines.push(`- Comando: \`${item.command}\``)
    if (item.when) lines.push(`- Cuando: ${item.when}`)
  }
  if (item.related && item.related.length > 0) lines.push(`- Relacionados: ${item.related.join(', ')}`)
  if (item.source) lines.push(`- origen: ${item.source}`)
  const body = item.body.replace(/\r\n/g, '\n').trim()
  if (body.length > 0) {
    lines.push('')
    lines.push(...body.split('\n'))
  }
  return lines
}

export function renderExportBlock(doc: ExportDoc, items: readonly ExportItem[], includeProposed: boolean): string {
  const selected = itemsForExport(items, includeProposed)
  const lines = [START_MARKER, '']
  const sections = SECTIONS[doc]
    .map((section) => ({
      title: section.title,
      blocks: selected.filter((item) => item.type === section.type).map(renderItem),
    }))
    .filter((section) => section.blocks.length > 0)

  if (sections.length === 0) {
    lines.push(includeProposed ? 'Sin ítems para exportar todavía' : 'Sin ítems confirmados todavía')
  } else {
    sections.forEach((section, index) => {
      if (index > 0) lines.push('')
      lines.push(`## ${section.title}`, '')
      section.blocks.forEach((block, itemIndex) => {
        if (itemIndex > 0) lines.push('')
        lines.push(...block)
      })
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
    item.body,
    item.source,
    item.then,
    item.when,
    item.command,
    item.layer,
    item.kind,
    item.stance,
    item.flow,
    ...(item.appliesTo ?? []),
    ...(item.related ?? []),
    ...(item.fields ?? []).flatMap((field) => [field.name, field.type, field.rule ?? '']),
    ...(item.relations ?? []).map((relation) => relation.target),
  ].join('\n')
  return text.includes(START_MARKER) || text.includes(END_MARKER)
}

function compareIds(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}
