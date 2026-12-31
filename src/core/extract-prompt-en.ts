import type { ContextConfig } from './config'
import { readIdPrefixes, type IdPrefixes } from './id-prefixes'
import { configPath, itemsPath, PROJECT_DIR } from './paths'

export function buildExtractPromptEn(sourcePath: string, config: ContextConfig, occupiedIds: readonly string[]): string {
  const ids = [...new Set(occupiedIds)].sort()
  const occupied = ids.length === 0 ? 'No occupied ids.' : ids.map((id) => `- ${id}`).join('\n')
  const prefixes = readIdPrefixes(config as Record<string, unknown>)
  const source = `${sourcePath}#L1`

  return `Read \`${PROJECT_DIR}/${sourcePath}\` and create one file per item in \`${itemsPath()}/<ID>.md\`.

The file name is the same as the id. Keys are in English and values are exactly as the schema defines them. status is always propuesto. source is \`${sourcePath}#L<n>\` with the real line of that file.

You do not know this project: everything you need is in this message. Do not assume fields, values or conventions that do not appear here.

Goal: everything the source says ends up as an item or in the final report. Every item starts as propuesto and a person reviews it, so create the item when its values can be taken from the source with the rules in this message. Leave out only what these rules cannot derive.

Occupied ids, do not reuse them:
${occupied}

Id prefixes by type. The id is the prefix, a hyphen and three digits. Number consecutively from the highest occupied id of that prefix:
${prefixLines(prefixes)}

${layersSection(config.layers)}

What each type is:
- BR (business rule): a domain behaviour with a trigger and a consequence. Everything the source lists as a business rule is BR, including uniqueness rules.
- AR (architecture): a layer (kind capa) or a design practice that must be used or avoided (kind patron with stance).
- DT (data structure): a collection or entity with fields and their types. One DT per collection.
- HR (quality rule): a check that runs with a command at a fixed moment. One HR per command and moment.

Fields:
- BR: id, type, title, status, when, then. Optional: applies_to, flow, order, related.
- AR: id, type, title, status, source. At least one of layer or kind (kind is capa or patron). Optional: stance (usar or evitar), decision, reason, rejected_alternative, related.
- DT: id, type, title, status, fields (each field has name and type; rule is optional). Optional: definition, relations (target DT-NNN and cardinality 1-1, 1-N or N-N), related.
- HR: id, type, title, status, command, when (commit, tarea or merge). Optional: related.
- Optional on every type: severity, scope, origin.
- Every item has source. Do not add keys that are not in this list: the schema rejects them.

How to fill each type:

BR and flows (the decision diagram appears only when rules have flow and order):
- flow is the name of the action that triggers the rule, lowercase and a noun: loan, return, booking. All rules evaluated in the same action share exactly the same flow.
- order is an integer from 1 inside each flow: first the validations that reject the action, in the order they appear in the source; then the effects that happen when the action continues.
- In a rule with flow, when is the condition that is evaluated (the book is out of stock) and then is what happens if it holds (the loan is rejected).
- Rules that do not depend on an action (invariants such as uniqueness or a computed state) have no flow or order.
- applies_to lists the affected collections or entities, with the same name as their DT.

AR:
- Each layer is an AR with kind capa and layer equal to the exact layer name. title describes its responsibility.
- Required practices with no executable command (strict typing, no secrets in code, validate input, atomicity, error codes, test types) are AR with kind patron and stance usar; prohibitions use stance evitar. If the practice belongs to a layer, also add layer.
- Dependencies on other systems (only X consumes it, it only talks to Y) are AR with kind patron.
- If the source explains an architecture decision, decision is what was decided, reason is why and rejected_alternative is the option that was discarded. reason and rejected_alternative go only if there is decision. Do not write them if the source does not give the reason or the alternative.

DT:
- One DT per collection, with every field from the source. Each field has the exact name and type; field notes (required, unique, optional, default, enum, ranges) go in rule.
- Indexes go in rule of each involved field (for example: unique index; composite index with due_date).
- Each foreign key creates a relation. If collection X has \`y_id\` pointing to Y, the relation is written on Y's DT: target is the id of X's DT and cardinality 1-N, unless the source states another cardinality. No foreign key is left without a relation.
- A collection that joins two others keeps two 1-N relations; do not write N-N between the other two.
- Create every DT first to know their ids and then write the relations.
- definition is what the entity means in the business, in one sentence (Member: person with an active membership who can book classes). Write it only if the source explains it; do not infer it from the fields.

HR:
- when depends on where the check runs: pre-commit hook → commit; CI pipeline, pull request or merge → merge; criterion to mark a task as done → tarea.
- If a hook or pipeline runs several steps, create one HR per step and moment. The same command at two moments is two HRs.
- command: use the exact command if it appears anywhere in the source (for example in the acceptance criteria). If only the step name appears (lint, typecheck, test --coverage), the command is \`<manager> run <step>\` and options go after \`--\` (test --coverage → \`npm run test -- --coverage\`). <manager> is the one the source names (npm, pnpm, yarn); if it names none and the stack is JavaScript or TypeScript (Node, NestJS, React…), use npm. If the step is a description with no script name, use \`<manager> run <description-in-kebab-case>\`.
- When the command does not appear literally in the source, write in the body "Derived command, confirm." and mention it in the report: the person corrects it on review. Do not leave a check without an HR only because the source does not write the command. Only if the stack is not JavaScript or TypeScript and the source gives no command, do not create the HR and mention it in the report.
- Thresholds (coverage ≥ 90 %, no warnings) go in title and in the body.

Severity, scope and origin (every type):
- severity is must or should, in English. Decide from what the source says, even if it does not use those words:
  - must: business rules, constraints (no, never, only, exclusive, forbidden), requirements (required, mandatory, must, always), the stack and dependencies the source fixes, the data structures it defines and every quality check or CI step.
  - should: what the source presents as a suggestion, preference or ideal (suggested, recommended, should, preferable, ideally, if possible).
  - If the source itself is unsure (maybe, to be defined, to be confirmed), do not write severity: the item is treated as should and the person sees it on review.
- scope is global or a list of globs with the paths the rule is limited to (for example \`src/pagos/**\`). Write global only if the source says it applies to the whole project. If it says nothing, do not write scope. Do not invent paths. The globs decide the per-path export files.
- origin is who defined the rule and why, in one sentence (for example: Box management, to avoid full classes). Write it only if the source says so. It does not replace source.

What is not an item: goal, scope, exclusions, endpoints, deliverables (README, seed) and acceptance criteria that do not add a command or a new rule. Do not create items from those; mention them in the report only if you are unsure.

Ideal source format. If the source follows it, translate each line as written. If it is free text, apply the same criteria.

~~~markdown
## Layers
- <layer> → <layer> → <layer>

## Business rules (BR)
- <title> | when: <condition> | then: <consequence> [| applies to: <collection>, <collection>] [| flow: <action> | order: <n>] [| severity: must|should] [| scope: global|<glob>, <glob>] [| origin: <who and why>]

## Architecture (AR)
- <title> | layer: <one of the layers> | kind: capa|patron | stance: usar|evitar [| decision: <what was decided> | reason: <why> | rejected: <alternative>] [| severity: must|should] [| scope: …] [| origin: …]

## Data structures (DT)
### <collection>
[- definition: <what it means in the business>]
- <field>: <type> [— <rule>]
- relations: -> <collection> (1-1|1-N|N-N)
[- severity: must|should | scope: … | origin: …]

## Quality rules (HR)
- <title> | command: <exact command> | when: commit|tarea|merge [| severity: must|should] [| scope: …] [| origin: …]

## Do not create items
- Context, scope, exclusions and deliverables.
~~~

How source wording maps to keys:
- BR: when → when, then → then, applies to → applies_to (list), flow → flow, order → order (integer).
- AR: layer → layer, kind → kind, stance → stance, decision → decision, reason → reason, rejected → rejected_alternative.
- DT: the title \`### <collection>\` → title. definition → definition. Each line \`field: type — rule\` → one fields entry with name, type and rule. \`-> <collection> (cardinality)\` → one relations entry.
- HR: command → command, when → when.
- Every type: severity → severity (must → must, should → should), scope → scope (global or a list of globs), origin → origin. On DT they go on the \`- severity: …\` line under the title.

Example of a well-written source:

~~~markdown
## Layers
- controllers → services → repositories

## Business rules (BR)
- Active member | when: the member is inactive | then: the booking is rejected | applies to: bookings, members | flow: booking | order: 1 | severity: must
- Bookings per day | when: the member already has 2 bookings that day | then: the booking is rejected | applies to: bookings | flow: booking | order: 2 | severity: must | origin: Box management, to avoid full classes
- Unique email | when: a member is created with an existing email | then: the signup is rejected | applies to: members | severity: must

## Architecture (AR)
- NestJS modules by domain | layer: services | kind: patron | stance: usar | severity: should | decision: one module per domain | reason: each domain can change without touching the others | rejected: one module per technical layer

## Data structures (DT)
### members
- definition: person with a membership who can book classes
- _id: ObjectId
- email: string — required, unique, unique index
- relations: -> bookings (1-N)
- severity: must
### bookings
- _id: ObjectId
- member_id: ObjectId — reference to members, required
- date: Date — required

## Quality rules (HR)
- Lint on pre-commit | command: npm run lint | when: commit | severity: must
- Typecheck on CI | command: npm run typecheck | when: merge

## Do not create items
- Out of scope: payments and reports
- Deliverables: reproducible seed and README
~~~

Rules:
- One item per idea.
- Do not invent anything that is not in the source.
- If something is ambiguous, do not create the item and mention it at the end.
- Do not modify or delete existing items or touch other files${config.layers.length === 0 ? `, except the layers key of \`${configPath()}\` as indicated above` : ''}.
- If a required field says PENDING or cannot be derived with these rules, do not create that item: mention it at the end.

Common mistakes to avoid:
- status is always propuesto, never confirmado.
- when of a BR is free text; when of an HR only accepts commit, tarea or merge.
- kind only accepts capa or patron (no accent); stance only accepts usar or evitar.
- severity only accepts must or should, in English: never required, recommended or the Spanish labels.
- scope is global or a list; a single glob also goes inside a list.
- An AR with kind capa and no layer does not appear in the layers view.
- Each DT field needs name and type. Without the type there is no DT: mention it at the end.
- relations.target is the id of the target DT (for example DT-002), not the collection name.
- cardinality only accepts 1-1, 1-N or N-N. An N-1 relation is written on the other DT as 1-N.
- related only contains ids that exist and never the item's own id.
- source points at the item line: the rule line for BR, AR and HR and the collection title line for DT. Count lines from 1, including empty ones.
- Quote YAML values that contain \`: \`, \`#\` or start with \`-\`, \`*\`, \`&\`, \`!\`, \`[\`, \`{\` or a backtick.
- The body, after the frontmatter, is the source text copied as written.

Minimal examples. The format is the file format; replace the values with what the source says. Example ids are not used if they are already occupied.

${exampleBlock('BR', brExample(source))}
${exampleBlock('AR', arExample(source))}
${exampleBlock('DT', dtExample(source))}
${exampleBlock('HR', hrExample(source))}

Before finishing, walk the source from top to bottom and check:
- Every line with content ended up in an item or is something that is not an item.
- All rules of the same action share flow and have order.
- Each foreign key has its relation.
- Each step of each hook or pipeline has its HR.
- Each used layer exists in \`${configPath()}\`.
- Each item has severity, except those the source itself leaves in doubt.

When you finish, run \`premisa check\` and fix your own errors.

Then write the report in this format:
- Created: how many items of each type.
- Derived: L<n>: <item> → <derived value and rule used>
- Not created: L<n>: <what the source says> → missing <field or data>
`
}

function layersSection(layers: readonly string[]): string {
  if (layers.length > 0) {
    return `Layers from config.yml, in this order. Use these exact names in layer; if the source names another layer, do not invent it and mention it in the report:
${layers.map((layer) => `- ${layer}`).join('\n')}`
  }
  return `Layers: config.yml does not have layers yet. If the source describes layers, write them in the layers key of \`${configPath()}\`, in the order a request travels, from outside in. Change only that key and leave the rest of the file unchanged.
- If the source describes the internal structure of the piece (folders or modules by responsibility), those are the layers.
- If it only describes dependencies with other systems (A → B → C), the layers are those systems.
- If the source does not describe layers, leave layers empty and use only kind on ARs.`
}

function prefixLines(prefixes: IdPrefixes): string {
  return (['BR', 'AR', 'DT', 'HR'] as const).map((type) => `- ${type}: ${prefixes[type]}-NNN`).join('\n')
}

function exampleBlock(type: string, body: string): string {
  return `Example ${type}\n~~~yaml\n${body}~~~`
}

function brExample(source: string): string {
  return `---
id: BR-901
type: BR
title: Example rule
status: propuesto
severity: must
scope: global
origin: Box management, to avoid full classes
when: the member is inactive
then: the booking is rejected
applies_to:
  - bookings
  - members
flow: booking
order: 1
source: ${source}
---
Text taken from the source.
`
}

function arExample(source: string): string {
  return `---
id: AR-901
type: AR
title: Example architecture
status: propuesto
severity: should
layer: API
kind: capa
stance: usar
decision: The API validates every input before it reaches the services
reason: Services always receive valid data
rejected_alternative: Validate in each service
source: ${source}
---
Text taken from the source.
`
}

function dtExample(source: string): string {
  return `---
id: DT-901
type: DT
title: Example data
status: propuesto
severity: must
definition: Person with a membership who can book classes
fields:
  - name: id
    type: string
  - name: email
    type: string
    rule: unique, indexed
relations:
  - target: DT-902
    cardinality: 1-N
source: ${source}
---
Text taken from the source.
`
}

function hrExample(source: string): string {
  return `---
id: HR-901
type: HR
title: Example quality
status: propuesto
severity: must
command: npm test
when: commit
source: ${source}
---
Text taken from the source.
`
}
