import { z } from 'zod'

export const configSchema = z.looseObject({
  layers: z.array(z.string().min(1)),
})

export type ContextConfig = z.infer<typeof configSchema>
