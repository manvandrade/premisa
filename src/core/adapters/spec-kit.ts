import type { AdapterItem, ExportAdapter, ExportDestination } from '../export-registry'
import { itemsForExport, renderSectionsBlock, type ExportItem, type ExportSection } from '../render-export'
import { itemSeverity } from '../severity'

export const specKitDestination: ExportDestination = {
  id: 'speckit',
  label: 'Spec Kit',
  detail: '.specify/memory/constitution.md y .context/brief.md',
  afterWrite: {
    text: 'Haz commit de los archivos y pídele a tu agente que escriba los specs con el brief:',
    command: '/speckit.specify @.context/brief.md',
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

export const constitutionAdapter: ExportAdapter = {
  id: 'constitution',
  destination: 'speckit',
  path: CONSTITUTION_PATH,
  fileTitle: 'Constitution',
  title: 'Constitution de Spec Kit',
  detail: 'Reglas obligatorias',
  help: 'Las reglas obligatorias (DEBE) de negocio, arquitectura y datos.',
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

export const briefAdapter: ExportAdapter = {
  id: 'brief',
  destination: 'speckit',
  path: '.context/brief.md',
  fileTitle: 'Brief',
  title: 'Brief para /speckit.specify',
  detail: 'Reglas recomendadas',
  help: 'Las reglas recomendadas (DEBERÍA) de negocio, arquitectura y datos. Las obligatorias solo se citan por su ID.',
  tab: 'brief.md',
  includes: isShould,
  renderBlock: (items, includeProposed) =>
    renderSectionsBlock(sections, items.filter(isShould), includeProposed, {
      tail: constitutionReference(items, includeProposed),
    }),
}
