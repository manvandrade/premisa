import type { ExportAdapter, ExportDestination } from '../export-registry'
import { renderSectionsBlock, type ExportSection } from '../render-export'

export const agentsDestination: ExportDestination = {
  id: 'agents',
  label: 'AGENTS.md',
  detail: 'Instrucciones para agentes en la raíz del repo',
}

const sections: ExportSection[] = [
  { title: 'Arquitectura', type: 'AR' },
  { title: 'Calidad', type: 'HR' },
]

export const agentsAdapter: ExportAdapter = {
  id: 'agents',
  destination: 'agents',
  path: 'AGENTS.md',
  fileTitle: 'Instrucciones para agentes',
  title: 'AGENTS.md',
  detail: 'Arquitectura y calidad',
  tab: 'AGENTS.md',
  types: sections.map((section) => section.type),
  renderBlock: (items, includeProposed) => renderSectionsBlock(sections, items, includeProposed),
}
