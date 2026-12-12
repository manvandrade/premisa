import { sortByDestination } from './destinations'
import type { ItemType } from './id-prefixes'
import type { ExportItem } from './render-export'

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
  /** Labels for Generar: list title, detail line and preview tab. */
  title: string
  detail: string
  tab: string
  /** Item types this file includes (counts, staleness, item view). */
  types: readonly ItemType[]
  /** The full marked block, START_MARKER to END_MARKER, ending with a newline. */
  renderBlock(items: readonly ExportItem[], includeProposed: boolean): string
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

/** Destinations from config.yml: each registered destination is on unless explicitly set to false. */
export function configuredDestinations(config: Record<string, unknown>, registry: ExportRegistry): Destinations {
  const raw = config.destinations
  const record = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  return Object.fromEntries(registry.destinations.map((destination) => [destination.id, record[destination.id] !== false]))
}

/** Adapters whose destination is on, in destination order. */
export function enabledAdapters(registry: ExportRegistry, destinations: Destinations): ExportAdapter[] {
  return registry.adapters.filter((adapter) => destinations[adapter.destination] !== false)
}

/** Enabled adapters that include items of this type. */
export function adaptersForType(registry: ExportRegistry, destinations: Destinations, type: ItemType): ExportAdapter[] {
  return enabledAdapters(registry, destinations).filter((adapter) => adapter.types.includes(type))
}
