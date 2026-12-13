import type { ExportAdapter, ExportDestination } from '../export-registry'
import { END_MARKER, START_MARKER } from '../premisa-block'

/** Optional: off until Ajustes turns it on. */
export const claudeDestination: ExportDestination = {
  id: 'claude',
  label: 'CLAUDE.md',
  detail: 'Hace que Claude Code lea AGENTS.md',
  defaultEnabled: false,
  detect: ['CLAUDE.md', '.claude'],
}

/** Claude Code import: the content lives in AGENTS.md and is never repeated here. */
export const CLAUDE_IMPORT = '@AGENTS.md'

export const claudeAdapter: ExportAdapter = {
  id: 'claude',
  destination: 'claude',
  path: 'CLAUDE.md',
  title: 'CLAUDE.md',
  detail: 'Enlace a AGENTS.md',
  help: 'Solo la línea @AGENTS.md, para que Claude Code lea las mismas reglas. Si ya tienes un CLAUDE.md, no se toca.',
  tab: 'CLAUDE.md',
  holdsItems: false,
  keepUserFile: {
    note: 'Ya tienes un CLAUDE.md propio y premisa no lo modifica. Si quieres que Claude Code lea AGENTS.md, añade a mano la línea @AGENTS.md.',
  },
  includes: () => false,
  renderBlock: () => `${START_MARKER}\n\n${CLAUDE_IMPORT}\n\n${END_MARKER}\n`,
}
