const GROK_RULE = /^\.cursor\/rules\/premisa[^/]*\.mdc$/
const COPILOT_INSTRUCTION = /^\.github\/instructions\/premisa[^/]*\.instructions\.md$/

/** Premisa-owned Grok Build or Copilot path file (whole-file lock). */
export function isOwnedExportPath(relativePath: string): boolean {
  const normalized = relativePath.replaceAll('\\', '/')
  return GROK_RULE.test(normalized) || COPILOT_INSTRUCTION.test(normalized)
}

/** Owned Grok Build and Copilot path files hash the whole file, including frontmatter. */
export function hashesWholeFile(relativePath: string): boolean {
  return isOwnedExportPath(relativePath)
}

export function isGrokRulePath(relativePath: string): boolean {
  return GROK_RULE.test(relativePath.replaceAll('\\', '/'))
}

export function isCopilotInstructionPath(relativePath: string): boolean {
  return COPILOT_INSTRUCTION.test(relativePath.replaceAll('\\', '/'))
}
