import type { ExportAdapter, ExportDestination } from '../export-registry'
import { t } from '../i18n'
import { briefPath } from '../paths'
import {
  exportContextLanguage,
  itemsForExport,
  renderSectionsBlock,
  specKitOn,
  type ExportContext,
  type ExportItem,
  type ExportSection,
} from '../render-export'

export const agentsDestination: ExportDestination = {
  id: 'agents',
  label: 'AGENTS.md',
  detail: `Instrucciones para agentes en la raíz del repo y ${briefPath()}`,
  /** Read by most agents: always suggested, so it has no `detect`. */
  recommended: true,
}

/** Points agents to the product and business context instead of repeating it. */
export const BRIEF_LINE = `Contexto de producto y reglas de negocio: ver \`${briefPath()}\``

function agentsSections(context: ExportContext): ExportSection[] {
  return [{ title: t(exportContextLanguage(context), 'export.section.HR'), type: 'HR' }]
}

function briefLine(context: ExportContext): string {
  return t(exportContextLanguage(context), 'export.agents.briefLine', { brief: briefPath() })
}

/** True when AGENTS.md should point at the brief: Spec Kit always has one; otherwise only if BR/AR/DT will be exported. */
export function agentsLinkBrief(items: readonly ExportItem[], includeProposed: boolean, context: ExportContext = {}): boolean {
  if (specKitOn(context)) return true
  return itemsForExport(items, includeProposed).some((item) => item.type === 'BR' || item.type === 'AR' || item.type === 'DT')
}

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
  renderBlock: (items, includeProposed, context) =>
    renderSectionsBlock(
      agentsSections(context),
      items.filter((item) => agentsAdapter.includes(item)),
      includeProposed,
      {
        language: exportContextLanguage(context),
        ...(agentsLinkBrief(items, includeProposed, context) ? { lead: [briefLine(context)] } : {}),
      },
    ),
}
