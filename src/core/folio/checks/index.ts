/**
 * Composition root for Folio checks. To add a check, write it in this folder and
 * list it here; the CLI, the board and the UI read the registry.
 */
import { createFolioRegistry } from '../registry'
import { formatCheck } from './format'
import { hrScriptCheck } from './hr-script'
import { referencesCheck } from './references'
import { scopeGlobCheck } from './scope-glob'
import { similarDuplicateCheck } from './similar-duplicate'

export const defaultFolioRegistry = createFolioRegistry({
  checks: [formatCheck, similarDuplicateCheck, referencesCheck, hrScriptCheck, scopeGlobCheck],
})
