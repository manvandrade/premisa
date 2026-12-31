import type { ContextConfig } from './config'
import { buildExtractPromptEn } from './extract-prompt-en'
import { DEFAULT_LANGUAGE, resolveLanguage, type SupportedLanguage } from './i18n'
import { readIdPrefixes, type IdPrefixes } from './id-prefixes'
import { configPath, itemsPath, PROJECT_DIR } from './paths'

export function buildExtractPrompt(
  sourcePath: string,
  config: ContextConfig,
  occupiedIds: readonly string[],
  language: SupportedLanguage = DEFAULT_LANGUAGE,
): string {
  if (resolveLanguage(language) === 'en') return buildExtractPromptEn(sourcePath, config, occupiedIds)
  const ids = [...new Set(occupiedIds)].sort()
  const occupied = ids.length === 0 ? 'No hay ids ocupados.' : ids.map((id) => `- ${id}`).join('\n')
  const prefixes = readIdPrefixes(config as Record<string, unknown>)
  const source = `${sourcePath}#L1`

  return `Lee \`${PROJECT_DIR}/${sourcePath}\` y crea un archivo por ítem en \`${itemsPath()}/<ID>.md\`.

El nombre del archivo es igual al id. Las claves van en inglés y los valores tal como define el esquema. status es siempre propuesto. source es \`${sourcePath}#L<n>\` con la línea real de ese archivo.

No conoces este proyecto: todo lo que necesitas está en este mensaje. No supongas campos, valores ni convenciones que no aparezcan aquí.

Objetivo: que todo lo que dice la fuente quede como ítem o en el informe final. Cada ítem nace propuesto y una persona lo revisa, así que crea el ítem cuando sus valores se obtienen de la fuente con las reglas de este mensaje. Solo deja fuera lo que estas reglas no permiten derivar.

Ids ocupados, no los reutilices:
${occupied}

Prefijos de id por tipo. El id es el prefijo, un guion y tres dígitos. Numera seguido a partir del mayor ocupado de ese prefijo:
${prefixLines(prefixes)}

${layersSection(config.layers)}

Qué es cada tipo:
- BR (regla de negocio): un comportamiento del dominio con un disparador y una consecuencia. Todo lo que la fuente lista como regla de negocio es BR, incluidas las de unicidad.
- AR (arquitectura): una capa (kind capa) o una práctica de diseño que se debe usar o evitar (kind patron con stance).
- DT (estructura de datos): una colección o entidad con campos y sus tipos. Una DT por colección.
- HR (regla de calidad): una comprobación que se ejecuta con un comando en un momento fijo. Una HR por comando y momento.

Campos:
- BR: id, type, title, status, when, then. Opcionales: applies_to, flow, order, related.
- AR: id, type, title, status, source. Al menos uno de layer o kind (kind es capa o patron). Opcionales: stance (usar o evitar), decision, reason, rejected_alternative, related.
- DT: id, type, title, status, fields (cada campo tiene name y type; rule es opcional). Opcionales: definition, relations (target DT-NNN y cardinality 1-1, 1-N o N-N), related.
- HR: id, type, title, status, command, when (commit, tarea o merge). Opcional: related.
- Opcionales en todos los tipos: severity, scope, origin.
- Todos llevan source. No añadas claves que no estén en esta lista: el esquema las rechaza.

Cómo completar cada tipo:

BR y flujos (el diagrama de decisión solo aparece si las reglas tienen flow y order):
- flow es el nombre de la acción que dispara la regla, en minúscula y en sustantivo: préstamo, devolución, reserva. Todas las reglas que se evalúan en la misma acción comparten exactamente el mismo flow.
- order es un entero desde 1 dentro de cada flow: primero las validaciones que rechazan la acción, en el orden en que aparecen en la fuente; después los efectos que ocurren cuando la acción sigue adelante.
- En una regla con flow, when es la condición que se evalúa (el libro no tiene stock) y then lo que pasa si se cumple (se rechaza el préstamo).
- Las reglas que no dependen de una acción (invariantes como la unicidad o un estado calculado) no llevan flow ni order.
- applies_to lista las colecciones o entidades afectadas, con el mismo nombre que su DT.

AR:
- Cada capa es una AR con kind capa y layer igual al nombre exacto de la capa. title describe su responsabilidad.
- Las prácticas obligatorias sin comando ejecutable (tipado estricto, sin secretos en el código, validar la entrada, atomicidad, códigos de error, tipos de test) son AR con kind patron y stance usar; las prohibiciones llevan stance evitar. Si la práctica pertenece a una capa, añade también layer.
- Las dependencias con otros sistemas (solo lo consume X, solo habla con Y) son AR con kind patron.
- Si la fuente explica una decisión de arquitectura, decision es lo que se decidió, reason por qué y rejected_alternative la opción que se descartó. reason y rejected_alternative solo van si hay decision. No los escribas si la fuente no da el motivo o la alternativa.

DT:
- Una DT por colección, con todos los campos de la fuente. Cada campo lleva name y type exactos; las notas del campo (requerido, único, opcional, default, enum, rangos) van en rule.
- Los índices van en rule de cada campo implicado (por ejemplo: índice único; índice compuesto con fecha_vencimiento).
- Cada clave foránea genera una relación. Si la colección X tiene \`y_id\` que apunta a Y, la relación se escribe en la DT de Y: target es el id de la DT de X y cardinality 1-N, salvo que la fuente diga otra cardinalidad. Ninguna clave foránea queda sin relación.
- Una colección que une otras dos se queda con dos relaciones 1-N; no escribas N-N entre las otras dos.
- Crea primero todas las DT para conocer sus ids y después escribe las relaciones.
- definition es qué significa la entidad en el negocio, en una frase (Socio: persona con membresía activa que puede reservar clases). Escríbela solo si la fuente lo explica; no la deduzcas de los campos.

HR:
- when según dónde corre la comprobación: hook pre-commit → commit; pipeline de CI, pull request o merge → merge; criterio para dar una tarea por terminada → tarea.
- Si un hook o pipeline corre varios pasos, crea una HR por paso y momento. Un mismo comando en dos momentos son dos HR.
- command: usa el comando exacto si aparece en cualquier parte de la fuente (por ejemplo en los criterios de aceptación). Si solo aparece el nombre del paso (lint, typecheck, test --coverage), el comando es \`<gestor> run <paso>\` y las opciones van tras \`--\` (test --coverage → \`npm run test -- --coverage\`). <gestor> es el que nombre la fuente (npm, pnpm, yarn); si no nombra ninguno y el stack es JavaScript o TypeScript (Node, NestJS, React…), usa npm. Si el paso es una descripción sin nombre de script, usa \`<gestor> run <descripción-en-kebab-case>\`.
- Cuando el comando no aparece literal en la fuente, escribe en el cuerpo «Comando derivado, confirmar.» y menciónalo en el informe: la persona lo corrige al revisar. No dejes una comprobación sin HR solo porque la fuente no escriba el comando. Solo si el stack no es JavaScript ni TypeScript y la fuente no da ningún comando, no crees la HR y menciónalo en el informe.
- Los umbrales (coverage ≥ 90 %, sin warnings) van en title y en el cuerpo.

Severidad, alcance y origen (todos los tipos):
- severity es must o should, en inglés. Decide por lo que dice la fuente, aunque no use esas palabras:
  - must: las reglas de negocio, las restricciones (no, nunca, solo, exclusivo, prohibido), los requisitos (requerido, obligatorio, debe, siempre), el stack y las dependencias que la fuente fija, las estructuras de datos que define y cada comprobación de calidad o paso de CI.
  - should: lo que la fuente presenta como sugerencia, preferencia o ideal (sugerido, recomendado, debería, preferible, idealmente, si es posible).
  - Si la propia fuente duda (quizás, a definir, por confirmar), no escribas severity: el ítem se trata como should y la persona lo ve al revisar.
- scope es global o una lista de globs con las rutas a las que se limita la regla (por ejemplo \`src/pagos/**\`). Escribe global solo si la fuente dice que aplica a todo el proyecto. Si no dice nada, no escribas scope. No inventes rutas. Los globs deciden los archivos por ruta al exportar.
- origin es quién definió la regla y por qué, en una frase (por ejemplo: Dirección del box, para evitar clases llenas). Escríbelo solo si la fuente lo dice. No repite source.

Lo que no es ítem: objetivo, alcance, exclusiones, endpoints, entregables (README, seed) y criterios de aceptación que no aportan un comando o una regla nueva. No crees ítems con eso; menciónalo en el informe solo si dudas.

Formato ideal de la fuente. Si la fuente lo sigue, traduce cada línea tal cual. Si es texto libre, aplica los mismos criterios.

~~~markdown
## Capas
- <capa> → <capa> → <capa>

## Reglas de negocio (BR)
- <título> | cuando: <condición> | entonces: <consecuencia> [| aplica a: <colección>, <colección>] [| flujo: <acción> | orden: <n>] [| severidad: debe|debería] [| alcance: global|<glob>, <glob>] [| origen: <quién y por qué>]

## Arquitectura (AR)
- <título> | capa: <una de las capas> | tipo: capa|patron | postura: usar|evitar [| decisión: <qué se decidió> | motivo: <por qué> | descartado: <alternativa>] [| severidad: debe|debería] [| alcance: …] [| origen: …]

## Estructuras de datos (DT)
### <colección>
[- definición: <qué significa en el negocio>]
- <campo>: <tipo> [— <regla>]
- relaciones: -> <colección> (1-1|1-N|N-N)
[- severidad: debe|debería | alcance: … | origen: …]

## Reglas de calidad (HR)
- <título> | comando: <comando exacto> | cuándo: commit|tarea|merge [| severidad: debe|debería] [| alcance: …] [| origen: …]

## No crear ítems
- Contexto, alcance, exclusiones y entregables.
~~~

Correspondencia de la fuente con las claves:
- BR: cuando → when, entonces → then, aplica a → applies_to (lista), flujo → flow, orden → order (entero).
- AR: capa → layer, tipo → kind, postura → stance, decisión → decision, motivo → reason, descartado → rejected_alternative.
- DT: el título \`### <colección>\` → title. definición → definition. Cada línea \`campo: tipo — regla\` → un elemento de fields con name, type y rule. \`-> <colección> (cardinalidad)\` → un elemento de relations.
- HR: comando → command, cuándo → when.
- Todos: severidad → severity (debe → must, debería → should), alcance → scope (global o lista de globs), origen → origin. En DT van en la línea \`- severidad: …\` bajo el título.

Ejemplo de fuente bien escrita:

~~~markdown
## Capas
- controllers → services → repositories

## Reglas de negocio (BR)
- Socio activo | cuando: el socio está inactivo | entonces: se rechaza la reserva | aplica a: reservas, socios | flujo: reserva | orden: 1 | severidad: debe
- Reservas por día | cuando: el socio ya tiene 2 reservas ese día | entonces: se rechaza la reserva | aplica a: reservas | flujo: reserva | orden: 2 | severidad: debe | origen: Dirección del box, para evitar clases llenas
- Email único | cuando: se crea un socio con un email existente | entonces: se rechaza el alta | aplica a: socios | severidad: debe

## Arquitectura (AR)
- Módulos NestJS por dominio | capa: services | tipo: patron | postura: usar | severidad: debería | decisión: un módulo por dominio | motivo: cada dominio cambia sin tocar los demás | descartado: un módulo por capa técnica

## Estructuras de datos (DT)
### socios
- definición: persona con membresía que puede reservar clases
- _id: ObjectId
- email: string — requerido, único, índice único
- relaciones: -> reservas (1-N)
- severidad: debe
### reservas
- _id: ObjectId
- socio_id: ObjectId — referencia a socios, requerido
- fecha: Date — requerido

## Reglas de calidad (HR)
- Lint en pre-commit | comando: npm run lint | cuándo: commit | severidad: debe
- Typecheck en CI | comando: npm run typecheck | cuándo: merge

## No crear ítems
- Fuera de alcance: pagos y reportes
- Entregables: seed reproducible y README
~~~

Reglas:
- Un ítem por idea.
- No inventes nada que no esté en la fuente.
- Si algo es ambiguo, no crees el ítem y menciónalo al final.
- No modifiques ni borres ítems existentes ni toques otros archivos${config.layers.length === 0 ? `, salvo la clave layers de \`${configPath()}\` como se indica arriba` : ''}.
- Si un campo obligatorio dice PENDIENTE o no se puede derivar con estas reglas, no crees ese ítem: menciónalo al final.

Errores frecuentes que debes evitar:
- status siempre es propuesto, nunca confirmado.
- when de una BR es texto libre; when de una HR solo admite commit, tarea o merge.
- kind solo admite capa o patron (sin tilde); stance solo admite usar o evitar.
- severity solo admite must o should, en inglés: nunca debe, debería, obligatoria ni recomendada.
- scope es global o una lista; un glob suelto también va dentro de una lista.
- Una AR con kind capa sin layer no aparece en la vista de capas.
- Cada campo de una DT necesita name y type. Sin el tipo no hay DT: menciónalo al final.
- relations.target es el id de la DT destino (por ejemplo DT-002), no el nombre de la colección.
- cardinality solo admite 1-1, 1-N o N-N. Una relación N-1 se escribe en la otra DT como 1-N.
- related solo contiene ids que existen y nunca el propio id.
- source apunta a la línea del ítem: la línea de la regla en BR, AR y HR y la línea del título de la colección en DT. Cuenta las líneas desde 1, incluidas las vacías.
- Entrecomilla en YAML los valores que contengan \`: \`, \`#\` o empiecen por \`-\`, \`*\`, \`&\`, \`!\`, \`[\`, \`{\` o una comilla invertida.
- El cuerpo, tras el frontmatter, es el texto de la fuente copiado tal cual.

Ejemplos mínimos. El formato es el del archivo; sustituye los valores por lo que diga la fuente. Los ids de ejemplo no se usan si ya están ocupados.

${exampleBlock('BR', brExample(source))}
${exampleBlock('AR', arExample(source))}
${exampleBlock('DT', dtExample(source))}
${exampleBlock('HR', hrExample(source))}

Antes de terminar, recorre la fuente de arriba abajo y comprueba:
- Cada línea con contenido acabó en un ítem o es de lo que no es ítem.
- Todas las reglas de una misma acción comparten flow y tienen order.
- Cada clave foránea tiene su relación.
- Cada paso de cada hook o pipeline tiene su HR.
- Cada layer usada existe en \`${configPath()}\`.
- Cada ítem tiene severity, salvo los que la propia fuente deja en duda.

Al terminar, corre \`premisa check\` y corrige tus propios errores.

Después, escribe el informe con este formato:
- Creados: cuántos ítems de cada tipo.
- Derivados: L<n>: <ítem> → <valor derivado y regla usada>
- No creados: L<n>: <qué dice la fuente> → falta <campo o dato>
`
}

function layersSection(layers: readonly string[]): string {
  if (layers.length > 0) {
    return `Capas de config.yml, en este orden. Usa estos nombres exactos en layer; si la fuente nombra otra capa, no la inventes y menciónala en el informe:
${layers.map((layer) => `- ${layer}`).join('\n')}`
  }
  return `Capas: config.yml todavía no tiene capas. Si la fuente describe capas, escríbelas en la clave layers de \`${configPath()}\`, en el orden en que pasa una petición, de fuera hacia dentro. Cambia solo esa clave y deja el resto del archivo igual.
- Si la fuente describe la estructura interna de la pieza (carpetas o módulos por responsabilidad), esas son las capas.
- Si solo describe dependencias con otros sistemas (A → B → C), las capas son esos sistemas.
- Si la fuente no describe capas, deja layers vacío y usa solo kind en las AR.`
}

function prefixLines(prefixes: IdPrefixes): string {
  return (['BR', 'AR', 'DT', 'HR'] as const).map((type) => `- ${type}: ${prefixes[type]}-NNN`).join('\n')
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
severity: must
scope: global
origin: Dirección del box, para evitar clases llenas
when: el socio está inactivo
then: se rechaza la reserva
applies_to:
  - reservas
  - socios
flow: reserva
order: 1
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
severity: should
layer: API
kind: capa
stance: usar
decision: La API valida cada entrada antes de llegar a los servicios
reason: Los servicios reciben siempre datos válidos
rejected_alternative: Validar en cada servicio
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
severity: must
definition: Persona con membresía que puede reservar clases
fields:
  - name: id
    type: string
  - name: email
    type: string
    rule: único, indexado
relations:
  - target: DT-902
    cardinality: 1-N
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
severity: must
command: npm test
when: commit
source: ${source}
---
Texto tomado de la fuente.
`
}
