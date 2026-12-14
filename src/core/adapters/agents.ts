import type { ExportAdapter, ExportDestination } from '../export-registry'
import { briefPath } from '../paths'
import { renderSectionsBlock, type ExportSection } from '../render-export'

export const agentsDestination: ExportDestination = {
  id: 'agents',
  label: 'AGENTS.md',
  detail: 'Instrucciones para agentes en la raíz del repo',
  /** Read by most agents: always suggested, so it has no `detect`. */
  recommended: true,
}

/** Points agents to the product and business context instead of repeating it. */
export const BRIEF_LINE = `Contexto de producto y reglas de negocio: ver \`${briefPath()}\``

const sections: ExportSection[] = [{ title: 'Calidad', type: 'HR' }]

/** Quality rules always go to AGENTS.md, must or should. */
export const agentsAdapter: ExportAdapter = {
  id: 'agents',
  destination: 'agents',
  path: 'AGENTS.md',
  fileTitle: 'Instrucciones para agentes',
  title: 'AGENTS.md',
  detail: 'Calidad',
  help: 'Todas las reglas de calidad, obligatorias o recomendadas, y un enlace al brief.',
  tab: 'AGENTS.md',
  includes: (item) => item.type === 'HR',
  renderBlock: (items, includeProposed) =>
    renderSectionsBlock(
      sections,
      items.filter((item) => agentsAdapter.includes(item)),
      includeProposed,
      { lead: [BRIEF_LINE] },
    ),
}
