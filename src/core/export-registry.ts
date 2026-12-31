import { sortByDestination } from './destinations'
import type { ItemType } from './id-prefixes'
import type { ExportContext, ExportItem } from './render-export'
import type { Scope, Severity } from './severity'

/** What an adapter needs to decide whether an item goes to its file. A missing severity reads as should. */
export type AdapterItem = { type: ItemType; severity?: Severity; scope?: Scope }

/**
 * A destination is what Ajustes switches on or off (config.yml `destinations.<id>`).
 * One destination can own several files (Spec Kit: constitution and brief).
 */
export type ExportDestination = {
  id: string
  /** Name shown in Ajustes and Generar. */
  label: string
  /** One line under the name in Ajustes. */
  detail: string
  /** Optional "Después de escribir" tip shown in Generar while the destination is on. */
  afterWrite?: { text: string; command: string }
  /** Whether the destination is on when config.yml does not say. Defaults to true. */
  defaultEnabled?: boolean
  /**
   * Paths (relative to the project root) that show the repo already uses this tool; any of
   * them makes premisa suggest the destination when asking. Without it, the suggestion is
   * `defaultEnabled`.
   */
  detect?: readonly string[]
  /** Marked «Recomendado» when premisa asks which destinations to use. */
  recommended?: boolean
}

/**
 * An adapter turns the canonical items into one generated file. The core merges the
 * block into the file between premisa markers, so the adapter never touches user text.
 */
export type ExportAdapter = {
  id: string
  destination: string
  /** Path relative to the project root. */
  path: string
  /** Heading written above the block when the file does not exist yet. */
  fileTitle?: string
  /** Labels for Generar: list title, short detail (two or three words) and preview tab. */
  title: string
  detail: string
  tab: string
  /** One plain sentence for the "¿Qué va en cada archivo?" panel in Generar. */
  help?: string
  /** False for a file that only points elsewhere (CLAUDE.md): Generar shows no item count. */
  holdsItems?: boolean
  /**
   * An existing file without premisa markers belongs to the user: premisa leaves it as it is
   * and Generar shows `note` instead of a diff.
   */
  keepUserFile?: { note: string }
  /**
   * Destinations that also allow writing this file. The brief belongs to Spec Kit
   * and is also written with AGENTS.md, so agents can read BR/AR/DT without Spec Kit.
   */
  alsoEnabledWith?: readonly string[]
  /** Whether this file holds the item, status aside (counts, staleness, item view). */
  includes(item: AdapterItem, context?: ExportContext): boolean
  /**
   * Ids the file mentions in any form, for the header inside the markers. Defaults to
   * the exported items it holds; an adapter that also cites other ids adds them here.
   */
  includedIds?(items: readonly ExportItem[], includeProposed: boolean, context: ExportContext): string[]
  /** The full marked block, START_MARKER to END_MARKER, ending with a newline. */
  renderBlock(items: readonly ExportItem[], includeProposed: boolean, context: ExportContext): string
  /**
   * Premisa owns the whole file: frontmatter on the first line, a generated-file
   * header, then the premisa block. The lock hashes the whole file.
   */
  ownsFile?: boolean
  /** YAML frontmatter written as the first lines of an owned file, including the closing `---`. */
  frontmatter?: string
  /** Leftover owned file whose glob is no longer exported. Generate shows it; write does not delete it. */
  orphan?: boolean
}

export type ExportRegistry = {
  readonly destinations: readonly ExportDestination[]
  readonly adapters: readonly ExportAdapter[]
}

/** Destination id → on/off. */
export type Destinations = Record<string, boolean>

/** Validates ids and orders destinations and adapters: AGENTS.md first, Spec Kit last. */
export function createExportRegistry(input: {
  destinations: readonly ExportDestination[]
  adapters: readonly ExportAdapter[]
}): ExportRegistry {
  const destinationIds = new Set<string>()
  for (const destination of input.destinations) {
    if (destinationIds.has(destination.id)) throw new Error(`Duplicate destination: ${destination.id}`)
    destinationIds.add(destination.id)
  }
  const adapterIds = new Set<string>()
  for (const adapter of input.adapters) {
    if (adapterIds.has(adapter.id)) throw new Error(`Duplicate adapter: ${adapter.id}`)
    if (!destinationIds.has(adapter.destination)) throw new Error(`Adapter ${adapter.id} has unknown destination: ${adapter.destination}`)
    adapterIds.add(adapter.id)
  }
  return {
    destinations: sortByDestination(input.destinations, (destination) => destination.id),
    adapters: sortByDestination(input.adapters, (adapter) => adapter.destination),
  }
}

export function findAdapter(registry: ExportRegistry, id: string): ExportAdapter | undefined {
  return registry.adapters.find((adapter) => adapter.id === id)
}

/** Destinations from config.yml: a boolean there wins; otherwise the destination's default (on unless optional). */
export function configuredDestinations(config: Record<string, unknown>, registry: ExportRegistry): Destinations {
  const raw = config.destinations
  const record = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  return Object.fromEntries(
    registry.destinations.map((destination) => {
      const value = record[destination.id]
      return [destination.id, typeof value === 'boolean' ? value : destination.defaultEnabled !== false]
    }),
  )
}

/** True once config.yml lists at least one destination: the user chose them (init, Generar or Ajustes). */
export function destinationsChosen(config: Record<string, unknown>): boolean {
  const raw = config.destinations
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  return Object.values(raw).some((value) => typeof value === 'boolean')
}

/** True when the adapter's destination, or one of `alsoEnabledWith`, is on. */
export function adapterEnabled(adapter: ExportAdapter, destinations: Destinations): boolean {
  if (destinations[adapter.destination] !== false) return true
  return (adapter.alsoEnabledWith ?? []).some((id) => destinations[id] !== false)
}

/** Adapters whose destination is on, in destination order. */
export function enabledAdapters(registry: ExportRegistry, destinations: Destinations): ExportAdapter[] {
  return registry.adapters.filter((adapter) => adapterEnabled(adapter, destinations))
}

/** Enabled adapters whose file holds this item. */
export function adaptersForItem(
  registry: ExportRegistry,
  destinations: Destinations,
  item: AdapterItem,
  adapters: readonly ExportAdapter[] = enabledAdapters(registry, destinations),
): ExportAdapter[] {
  const context = { speckit: destinations.speckit !== false, agents: destinations.agents !== false }
  return adapters.filter((adapter) => adapterEnabled(adapter, destinations) && adapter.includes(item, context))
}
