# Migraciones de formato

Premisa anota la versión del proyecto en `format_version`, dentro de `.context/config.yml`. El número que entiende esta copia está en `CURRENT_FORMAT_VERSION` (`src/core/migrations/index.ts`). Hoy es 1. Un `config.yml` sin esa clave es el formato 0.

Al arrancar el servidor y al exportar, un proyecto atrasado se actualiza solo. `premisa check` no escribe: si el formato está atrasado, avisa y sugiere `premisa migrate`. Si el proyecto es más nuevo que esta Premisa, no se toca nada y hay que actualizar Premisa.

## Cómo agregar una migración

1. Sube `CURRENT_FORMAT_VERSION` en uno.
2. Agrega una entrada al registro de `src/core/migrations/index.ts`. `from` es la versión anterior y `to` es `from + 1`. El registro queda en orden.
3. `migrate(root)` avanza un solo número. Tiene que poder correr dos veces y dejar el mismo resultado.
4. Solo escribe con `writeFileAtomic`. El último paso deja `format_version` en `to`, conservando comentarios y el orden de las claves que ya estaban.
5. `description` es el texto que ve quien corre `premisa migrate`.

Antes de aplicar migraciones, Premisa copia `.context/` a `.context/.backups/<fecha-hora>-format-<N>/` (sin anidar respaldos anteriores). Si un paso falla, se detiene, deja ese respaldo y no sigue. Para volver atrás, se reemplaza `.context/` con esa copia y se conserva `.context/.backups`.

`init` crea `.context/.gitignore` con la línea `.backups/`. La migración 0 → 1 lo crea si no existe.

## Cuándo hace falta

Cualquier cambio que rompa `src/core/item.ts`, `.context/config.yml` o `.context/premisa.lock` necesita una migración. Sin ella, un proyecto de alguien que ya usa Premisa puede perder datos o dejar de abrir.
