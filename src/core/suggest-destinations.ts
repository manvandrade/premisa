import { existsSync } from 'node:fs'
import path from 'node:path'
import { defaultRegistry } from './adapters'
import type { Destinations, ExportRegistry } from './export-registry'

/**
 * What premisa proposes when it asks which destinations to use: a destination with
 * `detect` paths is on when the repo has any of them; one without is on by default.
 */
export function suggestedDestinations(root: string, registry: ExportRegistry = defaultRegistry): Destinations {
  const base = path.resolve(root)
  return Object.fromEntries(
    registry.destinations.map((destination) => [
      destination.id,
      destination.detect
        ? destination.detect.some((relative) => existsSync(path.join(base, relative)))
        : destination.defaultEnabled !== false,
    ]),
  )
}

