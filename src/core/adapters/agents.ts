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
import { CONSTITUTION_PATH } from './spec-kit'

export const agentsDestination: ExportDestination = {
  id: 'agents',
  label: 'AGENTS.md',
  detail: `Instrucciones para agentes en la raíz del repo y ${briefPath()}`,
  /** Read by most agents: always suggested, so it has no `detect`. */
  recommended: true,
}

/** Points agents to the product and business context instead of repeating it. */
export const BRIEF_LINE = `Contexto de producto y reglas de negocio: ver \`${briefPath()}\``

/** With Spec Kit, required rules live in the constitution. */
export const CONSTITUTION_LINE = `Reglas obligatorias de negocio, arquitectura y datos: ver \`${CONSTITUTION_PATH}\``

/** With Spec Kit, recommended rules and context live in the brief. */
export const RECOMMENDED_BRIEF_LINE = `Contexto recomendado, producto, glosario y decisiones: ver \`${briefPath()}\``

function agentsSections(context: ExportContext): ExportSection[] {
  return [{ title: t(exportContextLanguage(context), 'export.section.HR'), type: 'HR' }]
}

function briefLine(context: ExportContext): string {
  return t(exportContextLanguage(context), 'export.agents.briefLine', { brief: briefPath() })
}

function specKitLead(context: ExportContext): string[] {
  const language = exportContextLanguage(context)
  return [
    t(language, 'export.agents.constitutionLine', { constitution: CONSTITUTION_PATH }),
    t(language, 'export.agents.recommendedBriefLine', { brief: briefPath() }),
  ]
}

/** True when AGENTS.md should point at the brief: Spec Kit always has one; otherwise only if BR/AR/DT will be exported. */
export function agentsLinkBrief(items: readonly ExportItem[], includeProposed: boolean, context: ExportContext = {}): boolean {
  if (specKitOn(context)) return true
  return itemsForExport(items, includeProposed).some((item) => item.type === 'BR' || item.type === 'AR' || item.type === 'DT')
}

function agentsLead(items: readonly ExportItem[], includeProposed: boolean, context: ExportContext): string[] | undefined {
  if (specKitOn(context)) return specKitLead(context)
  if (agentsLinkBrief(items, includeProposed, context)) return [briefLine(context)]
  return undefined
}

/** Quality rules always go to AGENTS.md, must or should. */
export const agentsAdapter: ExportAdapter = {
  id: 'agents',
  destination: 'agents',
  path: 'AGENTS.md',
  fileTitle: 'Instrucciones para agentes',
  title: 'AGENTS.md',
  detail: 'Calidad',
  help: 'Todas las reglas de calidad, obligatorias o recomendadas, y enlaces a la constitution y al brief.',
  tab: 'AGENTS.md',
  includes: (item) => item.type === 'HR',
  renderBlock: (items, includeProposed, context) => {
    const lead = agentsLead(items, includeProposed, context)
    return renderSectionsBlock(
      agentsSections(context),
      items.filter((item) => agentsAdapter.includes(item)),
      includeProposed,
      {
        language: exportContextLanguage(context),
        ...(lead ? { lead } : {}),
      },
    )
  },
}
