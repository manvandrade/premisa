/**
 * Composition root for export destinations. To add a destination, write its adapter in
 * this folder and list it here; the core (render, write, staleness, server, UI) reads
 * the registry and needs no changes.
 */
import { createExportRegistry } from '../export-registry'
import { agentsAdapter, agentsDestination } from './agents'
import { briefAdapter, constitutionAdapter, specKitDestination } from './spec-kit'

export const defaultRegistry = createExportRegistry({
  destinations: [agentsDestination, specKitDestination],
  adapters: [agentsAdapter, constitutionAdapter, briefAdapter],
})
