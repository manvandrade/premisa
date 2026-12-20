import type { AdapterItem, ExportAdapter, ExportDestination } from '../export-registry'
import { briefPath } from '../paths'
import { itemsForExport, renderSectionsBlock, specKitOn, type ExportContext, type ExportItem, type ExportSection } from '../render-export'
import { itemSeverity } from '../severity'

export const specKitDestination: ExportDestination = {
  id: 'speckit',
  label: 'Spec Kit',
  detail: '.specify/memory/constitution.md',
  detect: ['.specify'],
  afterWrite: {
    text: 'Haz commit de los archivos y pídele a tu agente que escriba los specs con el brief:',
    command: `/speckit.specify @${briefPath()}`,
  },
}

/** Business, architecture and data; quality goes to AGENTS.md. */
const sections: ExportSection[] = [
  { title: 'Negocio', type: 'BR' },
  { title: 'Arquitectura', type: 'AR' },
  { title: 'Estructuras', type: 'DT' },
]

const CONSTITUTION_PATH = '.specify/memory/constitution.md'

function isSpecKitType(item: AdapterItem): boolean {
  return sections.some((section) => section.type === item.type)
}

const isMust = (item: AdapterItem) => isSpecKitType(item) && itemSeverity(item) === 'must'
const isShould = (item: AdapterItem) => isSpecKitType(item) && itemSeverity(item) === 'should'

/** With Spec Kit, the brief holds should items; without it, every BR/AR/DT so the agent still sees them. */
function briefHolds(item: AdapterItem, context: ExportContext = {}): boolean {
  return specKitOn(context) ? isShould(item) : isSpecKitType(item)
}

export const constitutionAdapter: ExportAdapter = {
  id: 'constitution',
  destination: 'speckit',
  path: CONSTITUTION_PATH,
  fileTitle: 'Constitution',
  title: 'Constitution de Spec Kit',
  detail: 'Reglas obligatorias',
  help: 'Las reglas obligatorias de negocio, arquitectura y datos.',
  tab: 'constitution.md',
  includes: isMust,
  renderBlock: (items, includeProposed) => renderSectionsBlock(sections, items.filter(isMust), includeProposed),
}

/** Must items already in the constitution, by id and in section order: referenced, never repeated. */
function constitutionReference(items: readonly ExportItem[], includeProposed: boolean): string[] {
  const must = itemsForExport(items.filter(isMust), includeProposed)
  const ids = sections.flatMap((section) => must.filter((item) => item.type === section.type).map((item) => item.id))
  if (ids.length === 0) return []
  return ['## Constitution', '', `Obligatorios en \`${CONSTITUTION_PATH}\` (no se repiten aquí): ${ids.join(', ')}.`]
}

function oneLine(text: string): string {
  return text.replace(/\s*\r?\n\s*/g, ' ').trim()
}

function productSection(product: string | undefined): string[] {
  const text = product?.replace(/\r\n/g, '\n').trim()
  if (!text) return []
  return ['## Producto', '', ...text.split('\n')]
}

/** Every exported DT with a definition, must or should: the term, its id and what it means. */
function glossarySection(items: readonly ExportItem[]): string[] {
  const entries = items.filter((item) => item.type === 'DT' && item.definition)
  if (entries.length === 0) return []
  return ['## Glosario', '', ...entries.map((item) => `- ${item.title} (${item.id}): ${oneLine(item.definition!)}`)]
}

/** Every exported AR with a decision, must or should: what was decided, why and what was rejected. */
function decisionsSection(items: readonly ExportItem[]): string[] {
  const entries = items.filter((item) => item.type === 'AR' && item.decision)
  if (entries.length === 0) return []
  const lines = ['## Decisiones clave', '']
  for (const item of entries) {
    lines.push(`- ${item.id}: ${oneLine(item.decision!)}`)
    if (item.reason) lines.push(`  - Por qué: ${oneLine(item.reason)}`)
    if (item.rejectedAlternative) lines.push(`  - Alternativa descartada: ${oneLine(item.rejectedAlternative)}`)
  }
  return lines
}

function joinSections(...parts: string[][]): string[] {
  return parts.filter((part) => part.length > 0).flatMap((part, index) => (index > 0 ? ['', ...part] : part))
}

/**
 * Should items of business, architecture and data, plus Producto, Glosario and
 * Decisiones clave. Must items stay in the constitution and are cited by id only.
 * Without Spec Kit the brief holds every BR/AR/DT item, must and should.
 */
export const briefAdapter: ExportAdapter = {
  id: 'brief',
  destination: 'speckit',
  alsoEnabledWith: ['agents'],
  path: briefPath(),
  fileTitle: 'Brief',
  title: 'Brief',
  detail: 'Reglas y contexto',
  help: 'Las reglas de negocio, arquitectura y datos que lee el agente, más producto, glosario y decisiones clave. Con Spec Kit, las obligatorias van a la constitution y aquí solo se citan por su ID.',
  tab: 'brief.md',
  includes: briefHolds,
  // Its own items, plus the constitution ids it references and the glossary and decision entries.
  includedIds: (items, includeProposed, context) =>
    itemsForExport(items, includeProposed)
      .filter(
        (item) =>
          briefHolds(item, context) ||
          (specKitOn(context) && isMust(item)) ||
          (item.type === 'DT' && item.definition) ||
          (item.type === 'AR' && item.decision),
      )
      .map((item) => item.id),
  renderBlock: (items, includeProposed, context) => {
    const exported = itemsForExport(items, includeProposed)
    return renderSectionsBlock(sections, items.filter((item) => briefHolds(item, context)), includeProposed, {
      head: productSection(context.product),
      tail: joinSections(
        glossarySection(exported),
        decisionsSection(exported),
        specKitOn(context) ? constitutionReference(items, includeProposed) : [],
      ),
    })
  },
}
