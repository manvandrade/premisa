English: [README.md](README.md)

# Premisa

[![npm version](https://img.shields.io/npm/v/@premisa/cli)](https://www.npmjs.com/package/@premisa/cli)
[![CI](https://github.com/manvandrade/premisa/actions/workflows/ci.yml/badge.svg)](https://github.com/manvandrade/premisa/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/manvandrade/premisa/blob/main/LICENSE)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](https://nodejs.org/)

Premisa es una herramienta local para cargar, revisar y exportar el contexto que usan los agentes de IA de un proyecto.
El contexto vive en archivos dentro de `.premisa/`. Una persona lo confirma y Premisa lo escribe en los archivos que leen los agentes. No hay base de datos: el historial lo da git.

![Premisa](https://raw.githubusercontent.com/manvandrade/premisa/main/docs/images/premisa-demo.png)

## Para quién es

Devs y equipos, también de empresas grandes o reguladas, que trabajan con agentes de IA y necesitan que una persona revise el contexto antes de que un agente lo use.

## Instalación

Hace falta Node.js 22 o superior.

```bash
npx @premisa/cli demo
cd premisa-demo && npx @premisa/cli
```

`npx @premisa/cli demo` crea `./premisa-demo`. El segundo comando abre ese ejemplo. La interfaz escucha en `127.0.0.1:4319`. `--no-open` no abre el navegador. `PREMISA_PORT` cambia el puerto.

El comando instalado es `premisa`.

Para tener el comando `premisa` en cualquier carpeta:

```bash
npm i -g @premisa/cli
premisa
```

## Flujo

1. **Agregar contexto.** Pegas notas o das de alta un ítem a mano. Desde la interfaz, Premisa arma un prompt para que tu agente escriba ítems en `.premisa/items/`.
2. **Revisar.** Lo nuevo queda propuesto. La interfaz muestra el ítem, su fuente y los errores de formato.
3. **Confirmar.** Solo una persona pasa un ítem a confirmado.
4. **Generar archivos.** Premisa exporta los ítems confirmados a los destinos activos en Ajustes.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `premisa init [dir]` | Crea `.premisa/` vacío. En una terminal pregunta qué archivos generar. `--destinations agents,claude,grok-build,copilot,speckit` elige sin preguntar. Sin terminal, `premisa init` activa los destinos detectados en el repo; `--destinations` siempre manda. |
| `premisa demo [dir]` | Crea un proyecto de ejemplo listo para abrir. Por defecto, `./premisa-demo`. Si el directorio existe y tiene archivos, no toca nada y termina con error. |
| `premisa check [dir]` | Valida ítems, referencias y fuentes. Termina con error si encuentra problemas. |
| `premisa migrate [dir]` | Actualiza `.premisa/` al formato de esta versión. `--dry-run` muestra el cambio sin escribir. |
| `premisa export <archivo> [dir]` | Escribe un archivo generado: `agents`, `claude`, `constitution`, `brief`, o un archivo de Grok Build o Copilot. `grok-build` y `copilot` escriben todos los archivos actuales de ese destino. No escribe si `check` falla. |
| `premisa [dir] --no-open` | Abre la interfaz. `--no-open` no abre el navegador. |

## Qué hay en `.premisa/`

- `config.yml`: versión del formato, capas, destinos activos y, si quieres, el texto de producto.
- `items/<ID>.md`: un archivo por ítem. El tipo va en el archivo. El ID no cambia.
- `sources/`: las notas de origen. Cada ítem apunta a un archivo y una línea, por ejemplo `sources/notas.md#L8`.
- `brief.md`: lo escribe la exportación de Spec Kit.
- `premisa.lock`: hashes de los archivos generados.
- `.gitignore`: deja `.backups/` fuera de git.

Hay cuatro tipos: reglas de negocio (BR), arquitectura (AR), estructuras de datos (DT) y reglas de calidad (HR). En el archivo, el estado es `propuesto` o `confirmado`. En la interfaz, propuesto se lee «por revisar». `severity` es `must` (Obligatoria) o `should` (Recomendada).

## Qué exporta

Por defecto Premisa escribe solo `AGENTS.md`. CLAUDE.md, Grok Build, Copilot y Spec Kit son opcionales y quedan apagados hasta que los actives en Ajustes. Se exportan los ítems confirmados, y solo a los destinos activos en Ajustes. En la interfaz, Generar puede incluir los propuestos. Premisa escribe dentro de bloques marcados (`<!-- premisa:start -->` … `<!-- premisa:end -->`). El texto que está fuera de esas marcas se conserva. La interfaz muestra las diferencias antes de escribir.

- **AGENTS.md.** Todas las reglas de calidad, obligatorias o recomendadas. Con Spec Kit apunta a `.specify/memory/constitution.md` y a `.premisa/brief.md`. Sin Spec Kit apunta solo al brief.
- **CLAUDE.md** (opcional). La línea `@AGENTS.md`, para que Claude Code lea el mismo archivo. Si `CLAUDE.md` ya existe, Premisa no lo modifica.
- **Spec Kit** (opcional). `.specify/memory/constitution.md` lleva los ítems obligatorios de negocio, arquitectura y estructuras, y una línea que apunta a `.premisa/brief.md`. El brief lleva los recomendados, más Producto, Glosario y Decisiones clave. Sin Spec Kit, el brief lleva todos los de negocio, arquitectura y estructuras. Cada ítem exportado indica Obligatoria o Recomendada.
- **Grok Build** (opcional). Un `.cursor/rules/premisa-<slug>.mdc` por cada glob del `scope`. Ejemplo: `src/pagos/**` genera `.cursor/rules/premisa-src-pagos.mdc` con `alwaysApply: false` y ese glob. Si AGENTS.md está apagado, `.cursor/rules/premisa.mdc` lleva los ítems globales.
- **GitHub Copilot** (opcional). Un `.github/instructions/premisa-<slug>.instructions.md` por glob, con `applyTo`. Si AGENTS.md está apagado, `.github/copilot-instructions.md` lleva los ítems globales. El texto fuera de las marcas de premisa se conserva.

El orden al generar es AGENTS.md primero y Spec Kit al final.

## Folio

Folio es el revisor de Premisa. Corre chequeos deterministas y señala el ítem, la evidencia y un paso siguiente. Nunca confirma, edita ni escribe reglas, no da puntajes y no opina sobre seguridad. Si no encuentra nada, no dice nada.

Folio revisa el formato de los ítems, títulos duplicados, referencias, scripts de reglas de calidad que `package.json` no declara, y globs de alcance que no coinciden con ningún archivo cuando existe una carpeta de nombre parecido. No usa IA, ni red, ni telemetría.

## Qué no hace la v1

- Comparar el contexto con specs, dibujar un mapa de relaciones o listar en qué archivos del repo aparece cada ítem.
- Importar Word, PDF, Jira o Confluence. La carga es texto o Markdown.
- Agregar tipos distintos de los cuatro de arriba.
- Tema oscuro, historial propio o un skill para agentes. El historial lo da git.
- Ejecutar las reglas de calidad. Las deja escritas para el agente o el CI.
- Generar texto con IA. El agente es el tuyo.

## Requisitos

Node.js 22 o superior.

## Licencia

[MIT](LICENSE).

## English

Premisa is a local tool for loading, reviewing and exporting the context AI coding agents use. Everything lives in `.premisa/`; a person confirms each item, and Premisa writes only that into the files agents read. Git keeps the history.

It is for developers and teams, including regulated ones, who need a human to approve that context. By default Premisa writes only `AGENTS.md`. CLAUDE.md, Grok Build, Copilot and Spec Kit are optional. It does not run AI, execute quality rules, import office or ticket systems, or add other destinations.

Requires Node.js 22 or newer. MIT license. The installed command is `premisa`. Try it with `npx @premisa/cli demo`, then `cd premisa-demo && npx @premisa/cli`, or install it with `npm i -g @premisa/cli` and then run `premisa`.
