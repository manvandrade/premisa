import type { ExportAdapter, ExportDestination } from '../export-registry'
import { renderSectionsBlock, type ExportSection } from '../render-export'

export const specKitDestination: ExportDestination = {
  id: 'speckit',
  label: 'Spec Kit',
  detail: '.specify/memory/constitution.md y .context/brief.md',
  afterWrite: {
    text: 'Haz commit de los archivos y pídele a tu agente que escriba los specs con el brief:',
    command: '/speckit.specify @.context/brief.md',
  },
}

const constitutionSections: ExportSection[] = [
  { title: 'Arquitectura', type: 'AR' },
  { title: 'Calidad', type: 'HR' },
]

export const constitutionAdapter: ExportAdapter = {
  id: 'constitution',
  destination: 'speckit',
  path: '.specify/memory/constitution.md',
  fileTitle: 'Constitution',
  title: 'Constitution de Spec Kit',
  detail: 'Arquitectura y calidad',
  tab: 'constitution.md',
  types: constitutionSections.map((section) => section.type),
  renderBlock: (items, includeProposed) => renderSectionsBlock(constitutionSections, items, includeProposed),
}

const briefSections: ExportSection[] = [
  { title: 'Negocio', type: 'BR' },
  { title: 'Estructuras', type: 'DT' },
]

export const briefAdapter: ExportAdapter = {
  id: 'brief',
  destination: 'speckit',
  path: '.context/brief.md',
  fileTitle: 'Brief',
  title: 'Brief para /speckit.specify',
  detail: 'Negocio y estructuras',
  tab: 'brief.md',
  types: briefSections.map((section) => section.type),
  renderBlock: (items, includeProposed) => renderSectionsBlock(briefSections, items, includeProposed),
}
