export const SUPPORTED_LANGUAGES = ['es', 'en'] as const

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]

export const DEFAULT_LANGUAGE: SupportedLanguage = 'en'

/** `'es'` only when the value is exactly `es`; anything else falls back to English. */
export function resolveLanguage(value: unknown): SupportedLanguage {
  return value === 'es' ? 'es' : DEFAULT_LANGUAGE
}

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return value === 'es' || value === 'en'
}

/**
 * Language of generated export files. A missing `language` keeps the historical
 * Spanish labels; any other value goes through `resolveLanguage`.
 */
export function exportLanguage(value: unknown): SupportedLanguage {
  if (value === undefined || value === null || value === '') return 'es'
  return resolveLanguage(value)
}

const es = {
  'itemType.BR': 'Reglas de negocio',
  'itemType.AR': 'Arquitectura',
  'itemType.DT': 'Estructuras de datos',
  'itemType.HR': 'Reglas de calidad',
  'status.propuesto': 'por revisar',
  'status.confirmado': 'confirmado',
  'kind.capa': 'capa',
  'kind.patron': 'patrón',
  'stance.usar': 'usar',
  'stance.evitar': 'evitar',
  'severity.must': 'Obligatoria',
  'severity.should': 'Recomendada',
  'when.commit': 'commit',
  'when.tarea': 'tarea',
  'when.merge': 'merge',
  'cli.lang.invalid': 'Idioma no soportado: {lang}. Usa es o en.',
  'cli.init.destinations': 'Destinos: {list}. Puedes cambiarlos en Ajustes.',
  'cli.init.destinations.none': 'ninguno',
  'cli.init.ask': '¿Qué archivos va a generar premisa? (Enter acepta la sugerencia)',
  'cli.init.recommended': ' (recomendado)',
  'cli.init.yesNoRetry': '  Responde y o n: ',
  'cli.init.destination.agents.detail': 'Instrucciones para agentes en la raíz del repo y {brief}',
  'cli.init.destination.claude.detail': 'Hace que Claude Code lea AGENTS.md',
  'cli.init.destination.grok-build.detail': '.cursor/rules/*.mdc',
  'cli.init.destination.copilot.detail': '.github/copilot-instructions.md',
  'cli.init.destination.speckit.detail': '.specify/memory/constitution.md',
  'cli.init.unknownDestination': 'unknown-destination {id}',
  'cli.init.dirMissing': 'Directory not found: {path}',
  'cli.init.exists': '{project} already exists at {path}',
  'cli.init.createFailed': 'Could not create {project}',
  'cli.init.foundSpecify': 'Found .specify/; nothing was imported',
  'cli.init.foundAgents': 'Found AGENTS.md; nothing was imported',
  'cli.demo.next': '(o "premisa", si lo instalaste con npm i -g @premisa/cli)',
  'cli.demo.missingTemplate': 'No se encontró la plantilla del ejemplo: {path}',
  'cli.demo.notDirectory': 'No se creó el ejemplo: {path} no es un directorio. No se escribió nada.',
  'cli.demo.notEmpty': 'No se creó el ejemplo: {path} ya existe y no está vacío. No se escribió nada.',
  'cli.demo.createFailed': 'No se pudo crear el ejemplo',
  'cli.migrate.current': 'El proyecto ya está en el formato {version}.',
  'cli.migrate.dryRun': 'Se actualizaría del formato {from} al {to}. No se escribió nada.',
  'cli.migrate.done': 'Proyecto actualizado del formato {from} al {to}. Respaldo en {backup}',
  'cli.export.kept': '{path} ya existe y no se modifica',
  'cli.export.unchanged': '{path} sin cambios',
  'cli.export.written': '{path}: {count} ítems',
  'cli.serve.missingContext': 'No hay .premisa/ en este proyecto. Corre premisa init para crearlo, o premisa demo para un ejemplo.',
  'cli.serve.portInUse': 'El puerto {port} ya está en uso. Cámbialo con PREMISA_PORT (por ejemplo, PREMISA_PORT=4320).',
  'cli.format.newer': 'Este proyecto usa el formato {version} y tu Premisa soporta hasta {supported}. Actualiza Premisa.',
  'cli.format.behind': 'Este proyecto usa el formato {version}. Esta Premisa usa el {supported}. Corre premisa migrate para actualizarlo.',
  'cli.format.invalidVersion': 'format_version tiene que ser un entero mayor o igual que 0.',
  'cli.migrate.step0to1': 'Agrega format_version: 1 y crea {gitignore} si no existe',
  'cli.migrate.backupFailed': 'No se pudo crear el respaldo. {cause} No se escribió nada.',
  'cli.migrate.applyFailed': 'No se pudo aplicar la migración {from} → {to} ({description}). {cause} El respaldo quedó en {backup}. Para restaurar, reemplaza {project}/ con esa copia y conserva {backups}.',
  'cli.migrate.failed': 'falló',
  'cli.migrate.notMap': 'config.yml no es un mapa',
  'cli.migrate.noPath': 'No hay una migración desde el formato {version}.',
  'export.agents.fileTitle': 'Instrucciones para agentes',
  'export.agents.briefLine': 'Contexto de producto y reglas de negocio: ver `{brief}`',
  'export.agents.constitutionLine': 'Reglas obligatorias de negocio, arquitectura y datos: ver `{constitution}`',
  'export.agents.recommendedBriefLine': 'Contexto recomendado, producto, glosario y decisiones: ver `{brief}`',
  'export.constitution.briefLine': 'Reglas recomendadas, producto, glosario y decisiones: ver `{brief}`',
  'export.section.HR': 'Calidad',
  'export.section.BR': 'Negocio',
  'export.section.AR': 'Arquitectura',
  'export.section.DT': 'Estructuras',
  'export.empty.confirmed': 'Sin ítems confirmados todavía',
  'export.empty.any': 'Sin ítems para exportar todavía',
  'export.field.if': 'Si',
  'export.field.then': 'Entonces',
  'export.field.appliesTo': 'Aplica a',
  'export.field.flow': 'Flujo',
  'export.field.order': 'Orden',
  'export.field.layer': 'Capa',
  'export.field.fields': 'Campos',
  'export.field.relations': 'Relaciones',
  'export.field.command': 'Comando',
  'export.field.when': 'Cuando',
  'export.field.related': 'Relacionados',
  'export.field.source': 'origen',
  'export.field.severity': 'Severidad',
  'export.brief.product': 'Producto',
  'export.brief.glossary': 'Glosario',
  'export.brief.decisions': 'Decisiones clave',
  'export.brief.reason': 'Por qué',
  'export.brief.rejected': 'Alternativa descartada',
  'export.header.none': 'ninguno',
  'export.generated.header': 'Generado por Premisa. No editar a mano.',
  'export.grok.generalTitle': '.cursor/rules/premisa.mdc',
  'export.grok.generalDetail': 'Regla general',
  'export.grok.generalHelp': 'Ítems globales o sin alcance, obligatorios y recomendados, cuando AGENTS.md está apagado.',
  'export.grok.pathHelp': 'Ítems cuyo alcance incluye {glob}.',
  'export.grok.pathDescription': 'Reglas de Premisa para {glob}',
  'export.copilot.generalTitle': '.github/copilot-instructions.md',
  'export.copilot.generalDetail': 'Regla general',
  'export.copilot.generalHelp': 'Ítems globales o sin alcance, obligatorios y recomendados, cuando AGENTS.md está apagado.',
  'export.copilot.pathHelp': 'Ítems cuyo alcance incluye {glob}.',
  'export.copilot.fileTitle': 'Instrucciones de Copilot',
  'export.orphan.detail': 'Sobrante',
  'export.orphan.help': 'Este archivo ya no corresponde a un alcance exportado. Generar no lo borra.',
  'folio.missingScript': '{id} ejecuta {command}, pero package.json no tiene el script {script}',
  'folio.globTypo': '{id} apunta a {glob}, que no coincide con ningún archivo; ¿quisiste decir {suggestion}?',
  'folio.duplicateTitle': '{id} tiene el mismo título que {other}',
  'folio.missingRef': '{id} referencia {ref}, que no existe',
  'folio.format': '{message}',
} as const

export type MessageKey = keyof typeof es

const en = {
  'itemType.BR': 'Business rules',
  'itemType.AR': 'Architecture',
  'itemType.DT': 'Data structures',
  'itemType.HR': 'Quality rules',
  'status.propuesto': 'to review',
  'status.confirmado': 'confirmed',
  'kind.capa': 'layer',
  'kind.patron': 'pattern',
  'stance.usar': 'use',
  'stance.evitar': 'avoid',
  'severity.must': 'Required',
  'severity.should': 'Recommended',
  'when.commit': 'commit',
  'when.tarea': 'task',
  'when.merge': 'merge',
  'cli.lang.invalid': 'Unsupported language: {lang}. Use es or en.',
  'cli.init.destinations': 'Destinations: {list}. You can change them in Settings.',
  'cli.init.destinations.none': 'none',
  'cli.init.ask': 'Which files should premisa generate? (Enter accepts the suggestion)',
  'cli.init.recommended': ' (recommended)',
  'cli.init.yesNoRetry': '  Answer y or n: ',
  'cli.init.destination.agents.detail': 'Agent instructions at the repo root and {brief}',
  'cli.init.destination.claude.detail': 'Makes Claude Code read AGENTS.md',
  'cli.init.destination.grok-build.detail': '.cursor/rules/*.mdc',
  'cli.init.destination.copilot.detail': '.github/copilot-instructions.md',
  'cli.init.destination.speckit.detail': '.specify/memory/constitution.md',
  'cli.init.unknownDestination': 'unknown-destination {id}',
  'cli.init.dirMissing': 'Directory not found: {path}',
  'cli.init.exists': '{project} already exists at {path}',
  'cli.init.createFailed': 'Could not create {project}',
  'cli.init.foundSpecify': 'Found .specify/; nothing was imported',
  'cli.init.foundAgents': 'Found AGENTS.md; nothing was imported',
  'cli.demo.next': '(or "premisa", if you installed it with npm i -g @premisa/cli)',
  'cli.demo.missingTemplate': 'Example template not found: {path}',
  'cli.demo.notDirectory': 'The example was not created: {path} is not a directory. Nothing was written.',
  'cli.demo.notEmpty': 'The example was not created: {path} already exists and is not empty. Nothing was written.',
  'cli.demo.createFailed': 'Could not create the example',
  'cli.migrate.current': 'The project is already at format {version}.',
  'cli.migrate.dryRun': 'Would update from format {from} to {to}. Nothing was written.',
  'cli.migrate.done': 'Project updated from format {from} to {to}. Backup in {backup}',
  'cli.export.kept': '{path} already exists and is left unchanged',
  'cli.export.unchanged': '{path} unchanged',
  'cli.export.written': '{path}: {count} items',
  'cli.serve.missingContext': 'There is no .premisa/ in this project. Run premisa init to create it, or premisa demo for an example.',
  'cli.serve.portInUse': 'Port {port} is already in use. Change it with PREMISA_PORT (for example, PREMISA_PORT=4320).',
  'cli.format.newer': 'This project uses format {version} and your Premisa supports up to {supported}. Update Premisa.',
  'cli.format.behind': 'This project uses format {version}. This Premisa uses {supported}. Run premisa migrate to update it.',
  'cli.format.invalidVersion': 'format_version must be an integer greater than or equal to 0.',
  'cli.migrate.step0to1': 'Adds format_version: 1 and creates {gitignore} if it does not exist',
  'cli.migrate.backupFailed': 'Could not create the backup. {cause} Nothing was written.',
  'cli.migrate.applyFailed': 'Could not apply migration {from} → {to} ({description}). {cause} The backup is in {backup}. To restore, replace {project}/ with that copy and keep {backups}.',
  'cli.migrate.failed': 'failed',
  'cli.migrate.notMap': 'config.yml is not a map',
  'cli.migrate.noPath': 'There is no migration from format {version}.',
  'export.agents.fileTitle': 'Agent instructions',
  'export.agents.briefLine': 'Product and business context: see `{brief}`',
  'export.agents.constitutionLine': 'Required business, architecture and data rules: see `{constitution}`',
  'export.agents.recommendedBriefLine': 'Recommended context, product, glossary and decisions: see `{brief}`',
  'export.constitution.briefLine': 'Recommended rules, product, glossary and decisions: see `{brief}`',
  'export.section.HR': 'Quality',
  'export.section.BR': 'Business',
  'export.section.AR': 'Architecture',
  'export.section.DT': 'Data structures',
  'export.empty.confirmed': 'No confirmed items yet',
  'export.empty.any': 'No items to export yet',
  'export.field.if': 'If',
  'export.field.then': 'Then',
  'export.field.appliesTo': 'Applies to',
  'export.field.flow': 'Flow',
  'export.field.order': 'Order',
  'export.field.layer': 'Layer',
  'export.field.fields': 'Fields',
  'export.field.relations': 'Relations',
  'export.field.command': 'Command',
  'export.field.when': 'When',
  'export.field.related': 'Related',
  'export.field.source': 'source',
  'export.field.severity': 'Severity',
  'export.brief.product': 'Product',
  'export.brief.glossary': 'Glossary',
  'export.brief.decisions': 'Key decisions',
  'export.brief.reason': 'Why',
  'export.brief.rejected': 'Rejected alternative',
  'export.header.none': 'none',
  'export.generated.header': 'Generated by Premisa. Do not edit by hand.',
  'export.grok.generalTitle': '.cursor/rules/premisa.mdc',
  'export.grok.generalDetail': 'General rule',
  'export.grok.generalHelp': 'Global or unscoped items, required and recommended, when AGENTS.md is off.',
  'export.grok.pathHelp': 'Items whose scope includes {glob}.',
  'export.grok.pathDescription': 'Premisa rules for {glob}',
  'export.copilot.generalTitle': '.github/copilot-instructions.md',
  'export.copilot.generalDetail': 'General rule',
  'export.copilot.generalHelp': 'Global or unscoped items, required and recommended, when AGENTS.md is off.',
  'export.copilot.pathHelp': 'Items whose scope includes {glob}.',
  'export.copilot.fileTitle': 'Copilot instructions',
  'export.orphan.detail': 'Leftover',
  'export.orphan.help': 'This file no longer matches an exported scope. Generate does not delete it.',
  'folio.missingScript': '{id} runs {command}, but package.json has no {script} script',
  'folio.globTypo': '{id} scopes {glob}, which matches no files; did you mean {suggestion}?',
  'folio.duplicateTitle': '{id} has the same title as {other}',
  'folio.missingRef': '{id} references {ref}, which does not exist',
  'folio.format': '{message}',
} as const satisfies Record<MessageKey, string>

export const dictionaries: Record<SupportedLanguage, Record<MessageKey, string>> = { es, en }

export type MessageVars = Record<string, string | number>

const DESTINATION_DETAIL_KEYS = {
  agents: 'cli.init.destination.agents.detail',
  claude: 'cli.init.destination.claude.detail',
  'grok-build': 'cli.init.destination.grok-build.detail',
  copilot: 'cli.init.destination.copilot.detail',
  speckit: 'cli.init.destination.speckit.detail',
} as const satisfies Record<string, MessageKey>

/** CLI line under a destination name. Unknown ids keep the registry text. */
export function destinationDetail(lang: SupportedLanguage, id: string, fallback: string, brief: string): string {
  const key = DESTINATION_DETAIL_KEYS[id as keyof typeof DESTINATION_DETAIL_KEYS]
  if (!key) return fallback
  return t(lang, key, key === 'cli.init.destination.agents.detail' ? { brief } : undefined)
}

export const ITEM_STATUSES = ['propuesto', 'confirmado'] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]

export const ARCHITECTURE_KINDS = ['capa', 'patron'] as const
export type ArchitectureKind = (typeof ARCHITECTURE_KINDS)[number]

export const ARCHITECTURE_STANCES = ['usar', 'evitar'] as const
export type ArchitectureStance = (typeof ARCHITECTURE_STANCES)[number]

export const QUALITY_WHENS = ['commit', 'tarea', 'merge'] as const
export type QualityWhen = (typeof QUALITY_WHENS)[number]

export const SEVERITY_VALUES = ['must', 'should'] as const
export type SeverityValue = (typeof SEVERITY_VALUES)[number]

const STATUS_KEYS = {
  propuesto: 'status.propuesto',
  confirmado: 'status.confirmado',
} as const satisfies Record<ItemStatus, MessageKey>

const KIND_KEYS = {
  capa: 'kind.capa',
  patron: 'kind.patron',
} as const satisfies Record<ArchitectureKind, MessageKey>

const STANCE_KEYS = {
  usar: 'stance.usar',
  evitar: 'stance.evitar',
} as const satisfies Record<ArchitectureStance, MessageKey>

const SEVERITY_KEYS = {
  must: 'severity.must',
  should: 'severity.should',
} as const satisfies Record<SeverityValue, MessageKey>

const WHEN_KEYS = {
  commit: 'when.commit',
  tarea: 'when.tarea',
  merge: 'when.merge',
} as const satisfies Record<QualityWhen, MessageKey>

/** Presentation label for the internal `status` value. Files keep `propuesto` / `confirmado`. */
export function statusLabel(lang: SupportedLanguage, status: ItemStatus): string {
  return t(lang, STATUS_KEYS[status])
}

/** Presentation label for AR `kind`. Files keep `capa` / `patron`. */
export function kindLabel(lang: SupportedLanguage, kind: ArchitectureKind): string {
  return t(lang, KIND_KEYS[kind])
}

/** Presentation label for AR `stance`. Files keep `usar` / `evitar`. */
export function stanceLabel(lang: SupportedLanguage, stance: ArchitectureStance): string {
  return t(lang, STANCE_KEYS[stance])
}

/** Presentation label for `severity`. Files keep `must` / `should`. Defaults to Spanish. */
export function severityLabelFor(severity: SeverityValue, lang: SupportedLanguage = DEFAULT_LANGUAGE): string {
  return t(lang, SEVERITY_KEYS[severity])
}

/** Presentation label for HR `when`. Files keep `commit` / `tarea` / `merge`. */
export function whenLabel(lang: SupportedLanguage, when: QualityWhen): string {
  return t(lang, WHEN_KEYS[when])
}

/** Looks up `key` in `lang` and replaces `{name}` placeholders. Missing vars stay as `{name}`. */
export function t(lang: SupportedLanguage, key: MessageKey, vars?: MessageVars): string {
  const template = dictionaries[lang][key]
  if (!vars) return template
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (placeholder, name: string) => {
    const value = vars[name]
    return value === undefined ? placeholder : String(value)
  })
}
