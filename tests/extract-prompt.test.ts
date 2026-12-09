import matter from 'gray-matter'
import { describe, expect, it } from 'vitest'
import { buildExtractPrompt, itemSchema } from '../src/core/index'

const config = { layers: ['Frontend', 'API', 'MongoDB'] }
const occupied = ['DT-003', 'BR-003', 'AR-005']

describe('buildExtractPrompt', () => {
  const prompt = buildExtractPrompt('sources/notas-coaches.md', config, occupied)

  it('lists occupied ids, layers and the propuesto rule', () => {
    expect(prompt).toContain('status es siempre propuesto')
    expect(prompt).toContain('sources/notas-coaches.md#L<n>')
    expect(prompt).toContain('- AR-005\n- BR-003\n- DT-003')
    expect(prompt).toContain('- Frontend\n- API\n- MongoDB')
    expect(prompt).toContain('Un ítem por idea.')
    expect(prompt).toContain('No inventes nada que no esté en la fuente.')
    expect(prompt).toContain('Si algo es ambiguo, no crees el ítem y menciónalo al final.')
    expect(prompt).toContain('El nombre del archivo es igual al id.')
    expect(prompt).toContain('Las claves van en inglés')
    expect(prompt).toContain('No modifiques ni borres ítems existentes ni toques otros archivos.')
    expect(prompt).toContain('corre `premisa check` y corrige tus propios errores.')
    expect(prompt).toMatchInlineSnapshot(`
      "Lee \`.context/sources/notas-coaches.md\` y crea un archivo por ítem en \`.context/items/<ID>.md\`.

      El nombre del archivo es igual al id. Las claves van en inglés y los valores tal como define el esquema. status es siempre propuesto. source es \`sources/notas-coaches.md#L<n>\` con la línea real de ese archivo.

      Ids ocupados, no los reutilices:
      - AR-005
      - BR-003
      - DT-003

      Capas de config.yml, en este orden:
      - Frontend
      - API
      - MongoDB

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

      Ejemplo BR
      ~~~yaml
      ---
      id: BR-901
      type: BR
      title: Ejemplo de regla
      status: propuesto
      when: ocurre el evento
      then: se aplica la consecuencia
      source: sources/notas-coaches.md#L1
      ---
      Texto tomado de la fuente.
      ~~~
      Ejemplo AR
      ~~~yaml
      ---
      id: AR-901
      type: AR
      title: Ejemplo de arquitectura
      status: propuesto
      layer: API
      kind: capa
      source: sources/notas-coaches.md#L1
      ---
      Texto tomado de la fuente.
      ~~~
      Ejemplo DT
      ~~~yaml
      ---
      id: DT-901
      type: DT
      title: Ejemplo de datos
      status: propuesto
      fields:
        - name: id
          type: string
      source: sources/notas-coaches.md#L1
      ---
      Texto tomado de la fuente.
      ~~~
      Ejemplo HR
      ~~~yaml
      ---
      id: HR-901
      type: HR
      title: Ejemplo de calidad
      status: propuesto
      command: npm test
      when: commit
      source: sources/notas-coaches.md#L1
      ---
      Texto tomado de la fuente.
      ~~~

      Al terminar, corre \`premisa check\` y corrige tus propios errores.
      "
    `)
  })

  it('embeds one example per type and each example passes itemSchema', () => {
    const blocks = [...prompt.matchAll(/~~~yaml\n([\s\S]*?)~~~/g)].map((match) => match[1] ?? '')

    expect(blocks).toHaveLength(4)
    const types = blocks.map((block) => {
      const parsed = itemSchema.safeParse(matter(block).data)
      expect(parsed.success).toBe(true)
      return parsed.success ? parsed.data.type : undefined
    })
    expect(types).toEqual(['BR', 'AR', 'DT', 'HR'])
  })
})
