import type { ContextConfig } from './config'

export function buildExtractPrompt(sourcePath: string, config: ContextConfig, occupiedIds: readonly string[]): string {
  const ids = [...new Set(occupiedIds)].sort()
  const occupied = ids.length === 0 ? 'No hay ids ocupados.' : ids.map((id) => `- ${id}`).join('\n')
  const layers = config.layers.length === 0 ? 'No hay capas.' : config.layers.map((layer) => `- ${layer}`).join('\n')
  const source = `${sourcePath}#L1`

  return `Lee \`.context/${sourcePath}\` y crea un archivo por ítem en \`.context/items/<ID>.md\`.

El nombre del archivo es igual al id. Las claves van en inglés y los valores tal como define el esquema. status es siempre propuesto. source es \`${sourcePath}#L<n>\` con la línea real de ese archivo.

Ids ocupados, no los reutilices:
${occupied}

Capas de config.yml, en este orden:
${layers}

Campos:
- BR: id, type, title, status, when, then. Opcionales: applies_to, flow, order, related.
- AR: id, type, title, status, source. Al menos uno de layer o kind (kind es capa o patron). Opcional: stance (usar o evitar), related.
- DT: id, type, title, status, fields (cada campo tiene name y type; rule es opcional). Opcionales: relations (target DT-NNN y cardinality 1-1, 1-N o N-N), related.
- HR: id, type, title, status, command, when (commit, tarea o merge). Opcional: related.

Reglas:
- Un ítem por idea.
- No inventes nada que no esté en la fuente.
- Si algo es ambiguo, no crees el ítem y menciónalo al final.
- No modifiques ni borres ítems existentes ni toques otros archivos.

Ejemplos mínimos. El formato es el del archivo; sustituye los valores por lo que diga la fuente. Los ids de ejemplo no se usan si ya están ocupados.

${exampleBlock('BR', brExample(source))}
${exampleBlock('AR', arExample(source))}
${exampleBlock('DT', dtExample(source))}
${exampleBlock('HR', hrExample(source))}

Al terminar, corre \`premisa check\` y corrige tus propios errores.
`
}

function exampleBlock(type: string, body: string): string {
  return `Ejemplo ${type}\n~~~yaml\n${body}~~~`
}

function brExample(source: string): string {
  return `---
id: BR-901
type: BR
title: Ejemplo de regla
status: propuesto
when: ocurre el evento
then: se aplica la consecuencia
source: ${source}
---
Texto tomado de la fuente.
`
}

function arExample(source: string): string {
  return `---
id: AR-901
type: AR
title: Ejemplo de arquitectura
status: propuesto
layer: API
kind: capa
source: ${source}
---
Texto tomado de la fuente.
`
}

function dtExample(source: string): string {
  return `---
id: DT-901
type: DT
title: Ejemplo de datos
status: propuesto
fields:
  - name: id
    type: string
source: ${source}
---
Texto tomado de la fuente.
`
}

function hrExample(source: string): string {
  return `---
id: HR-901
type: HR
title: Ejemplo de calidad
status: propuesto
command: npm test
when: commit
source: ${source}
---
Texto tomado de la fuente.
`
}
