import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { runCheck, type Issue } from './check'
import type { Item } from './item'
import { loadContext } from './load-context'
import { validateItemFile } from './validate-item-file'
import { END_MARKER, START_MARKER, mergePremisaBlock as mergeAgentsMd, type MergeBlockResult } from './premisa-block'
import { itemToExport, markerInExportItem, renderExportBlock } from './render-export'
import { writeFileAtomic } from './write-item'

export const AGENTS_MD_TYPES = ['AR', 'HR'] as const
export { END_MARKER, START_MARKER, mergeAgentsMd }

export type AgentsEntry = {
  item: Item
  body: string
}

export type MergeAgentsResult = MergeBlockResult

export type ExportAgentsResult =
  | { ok: true; changed: false }
  | { ok: true; changed: true; file: string; count: number }
  | { ok: false; code: 'invalid-markers' }
  | { ok: false; code: 'marker-in-content'; id: string; file: string }
  | { ok: false; code: 'check'; issues: Issue[] }

type Prepared = AgentsEntry & { file: string }

export function renderAgentsBlock(entries: readonly AgentsEntry[]): string {
  return renderExportBlock(
    'agents',
    entries.map((entry) => itemToExport(entry.item, entry.body)),
    false,
  )
}

export function exportAgents(root: string): ExportAgentsResult {
  const resolved = path.resolve(root)
  const check = runCheck(resolved)
  if (check.exitCode !== 0) return { ok: false, code: 'check', issues: check.issues }

  const prepared: Prepared[] = []
  for (const loaded of loadContext(resolved).items) {
    if (loaded.item.status !== 'confirmado' || !isAgentsType(loaded.item.type)) continue
    const parsed = validateItemFile(loaded.file)
    if (!parsed.ok) {
      return {
        ok: false,
        code: 'check',
        issues: parsed.errors.map((error) => ({
          file: error.file,
          line: error.line,
          code: 'invalid',
          message: error.message,
        })),
      }
    }
    prepared.push({ item: parsed.item, body: parsed.body, file: loaded.file })
  }

  const flagged = prepared.find((entry) => markerInExportItem(itemToExport(entry.item, entry.body)))
  if (flagged) return { ok: false, code: 'marker-in-content', id: flagged.item.id, file: flagged.file }

  const agentsFile = path.join(resolved, 'AGENTS.md')
  const existing = existsSync(agentsFile) ? readFileSync(agentsFile, 'utf8') : null
  const merged = mergeAgentsMd(existing, renderAgentsBlock(prepared))
  if (!merged.ok) return { ok: false, code: 'invalid-markers' }
  if (existing !== null && merged.content === existing) return { ok: true, changed: false }

  writeFileAtomic(agentsFile, merged.content)
  return { ok: true, changed: true, file: agentsFile, count: prepared.length }
}

function isAgentsType(type: string): type is (typeof AGENTS_MD_TYPES)[number] {
  return (AGENTS_MD_TYPES as readonly string[]).includes(type)
}
