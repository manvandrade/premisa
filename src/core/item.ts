import { z } from 'zod'
import { DEFAULT_ID_PREFIXES, type IdPrefixes, type ItemType } from './id-prefixes'
import { SEVERITIES } from './severity'

const ID_PATTERN = /^[A-Z]{2,4}-\d{3}$/
const DT_ID_PATTERN = /^[A-Z]{2,4}-\d{3}$/
const SOURCE_PATTERN = /^.+#L[1-9]\d*$/

const idSchema = z.string().regex(ID_PATTERN, 'Invalid id')
const sourceSchema = z.string().regex(SOURCE_PATTERN, 'Invalid source')
const textSchema = (message: string) => z.string().trim().min(1, message)
const globSchema = z.string().trim().min(1, 'Empty glob')
const scopeSchema = z.union([z.literal('global'), z.array(globSchema).min(1, 'Scope list is empty')], 'Scope must be global or a list of globs')

const commonShape = {
  id: idSchema,
  title: z.string('Title is required'),
  status: z.enum(['propuesto', 'confirmado'], 'Invalid status'),
  source: sourceSchema,
  severity: z.enum(SEVERITIES, 'Severity must be must or should').optional(),
  scope: scopeSchema.optional(),
  origin: z.string().trim().min(1, 'Origin is empty').optional(),
  related: z.array(idSchema).optional(),
  review_note: z.string().optional(),
  superseded_by: idSchema.optional(),
}

/** True when the item stays on disk but is out of exports and overlap warnings. */
export function isSuperseded(item: { superseded_by?: string; supersededBy?: string }): boolean {
  const value = item.superseded_by ?? item.supersededBy
  return typeof value === 'string' && value.length > 0
}

const businessRuleSchema = z
  .object({
    type: z.literal('BR'),
    ...commonShape,
    when: z.string('When is required'),
    then: z.string('Then is required'),
    applies_to: z.array(z.string()).optional(),
    flow: z.string().optional(),
    order: z.number().int().optional(),
  })
  .strict()

const architectureSchema = z
  .object({
    type: z.literal('AR'),
    ...commonShape,
    layer: z.string().min(1).optional(),
    kind: z.enum(['capa', 'patron']).optional(),
    stance: z.enum(['usar', 'evitar']).optional(),
    decision: textSchema('Decision is empty').optional(),
    reason: textSchema('Reason is empty').optional(),
    rejected_alternative: textSchema('Rejected alternative is empty').optional(),
  })
  .strict()

const fieldSchema = z
  .object({
    name: z.string('Field name is required'),
    type: z.string('Field type is required'),
    rule: z.string().optional(),
  })
  .strict()

const relationSchema = z
  .object({
    target: z.string('Target is required').regex(DT_ID_PATTERN, 'Invalid target'),
    cardinality: z.enum(['1-1', '1-N', 'N-N'], 'Invalid cardinality'),
  })
  .strict()

const dataSchema = z
  .object({
    type: z.literal('DT'),
    ...commonShape,
    definition: textSchema('Definition is empty').optional(),
    fields: z.array(fieldSchema).min(1),
    relations: z.array(relationSchema).optional(),
  })
  .strict()

const qualitySchema = z
  .object({
    type: z.literal('HR'),
    ...commonShape,
    command: z.string('Command is required'),
    when: z.enum(['commit', 'tarea', 'merge'], 'Invalid when'),
  })
  .strict()

const itemObjectSchema = z.discriminatedUnion('type', [
  businessRuleSchema,
  architectureSchema,
  dataSchema,
  qualitySchema,
])

export function itemSchemaFor(prefixes: IdPrefixes = DEFAULT_ID_PREFIXES) {
  return itemObjectSchema.superRefine((value, context) => {
    const prefix = value.id.slice(0, value.id.indexOf('-'))
    const allowed = new Set<string>([value.type, prefixes[value.type as ItemType]])
    if (!allowed.has(prefix)) {
      context.addIssue({
        code: 'custom',
        path: ['id'],
        message: `Prefix ${prefix} does not match type ${value.type}`,
      })
    }

    if (value.type === 'AR' && value.layer === undefined && value.kind === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['layer'],
        message: 'At least one of layer or kind is required',
      })
    }

    if (value.type === 'AR' && value.decision === undefined && (value.reason !== undefined || value.rejected_alternative !== undefined)) {
      context.addIssue({
        code: 'custom',
        path: ['decision'],
        message: 'Decision is required with reason or rejected_alternative',
      })
    }
  })
}

export const itemSchema = itemSchemaFor()

export type Item = z.infer<typeof itemSchema>
