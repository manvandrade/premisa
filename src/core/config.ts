import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { configFile } from './paths'
import { z } from 'zod'

export const configSchema = z.looseObject({
  layers: z.array(z.string().min(1)),
  /** Producto section of the brief. */
  product: z.string('Product must be text').optional(),
  /** Missing means format 0. See src/core/migrations. */
  format_version: z.number().int().min(0).optional(),
  /**
   * Presentation language. `es` or `en`. Missing on older projects.
   * An unsupported value is dropped so load still succeeds; callers use `resolveLanguage`.
   */
  language: z.enum(['es', 'en']).optional().catch(undefined),
})

export type ContextConfig = z.infer<typeof configSchema>

export type LoadConfigResult = { ok: true; config: ContextConfig } | { ok: false; message: string }

export function loadConfig(root: string): LoadConfigResult {
  const file = configFile(root)
  let raw: string
  try {
    raw = readFileSync(file, 'utf8')
  } catch {
    return { ok: false, message: `Config not found: ${file}` }
  }

  let data: unknown
  try {
    data = parse(raw)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid config'
    return { ok: false, message }
  }

  const parsed = configSchema.safeParse(data)
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid config' }
  }
  return { ok: true, config: parsed.data }
}
