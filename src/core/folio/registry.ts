import type { FolioCheck, FolioRegistry } from './types'

export function createFolioRegistry(input: { checks: readonly FolioCheck[] }): FolioRegistry {
  const ids = new Set<string>()
  for (const check of input.checks) {
    if (ids.has(check.id)) throw new Error(`Duplicate check: ${check.id}`)
    ids.add(check.id)
  }
  return { checks: input.checks }
}

export function findFolioCheck(registry: FolioRegistry, id: string): FolioCheck | undefined {
  return registry.checks.find((check) => check.id === id)
}
