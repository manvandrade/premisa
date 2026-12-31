/**
 * Composition root for export destinations. To add a destination, write its adapter in
 * this folder and list it here; the core (render, write, staleness, server, UI) reads
 * the registry and needs no changes.
 */
import { createExportRegistry } from '../export-registry'
import { agentsAdapter, agentsDestination } from './agents'
import { claudeAdapter, claudeDestination } from './claude'
import { copilotDestination } from './copilot'
import { grokBuildDestination } from './grok-build'
import { briefAdapter, constitutionAdapter, specKitDestination } from './spec-kit'

export const defaultRegistry = createExportRegistry({
  destinations: [agentsDestination, claudeDestination, grokBuildDestination, copilotDestination, specKitDestination],
  adapters: [agentsAdapter, claudeAdapter, constitutionAdapter, briefAdapter],
})
