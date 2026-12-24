import {
  kindLabel,
  severityLabelFor,
  stanceLabel,
  statusLabel,
  whenLabel,
  type SupportedLanguage,
} from './i18n'

const EXACT: Record<SupportedLanguage, Record<string, string>> = {
  es: {
    'Invalid id': 'Id inválido',
    'Invalid source': 'Fuente inválida',
    'Title is required': 'Falta el título',
    'Invalid status': 'Estado inválido',
    'Severity must be must or should': 'severity tiene que ser must (Obligatoria) o should (Recomendada)',
    'Empty glob': 'El glob está vacío',
    'Scope list is empty': 'La lista de scope está vacía',
    'Scope must be global or a list of globs': 'scope tiene que ser global o una lista de globs',
    'Origin is empty': 'origin está vacío',
    'When is required': 'Falta when',
    'Then is required': 'Falta then',
    'Decision is empty': 'decision está vacío',
    'Reason is empty': 'reason está vacío',
    'Rejected alternative is empty': 'rejected_alternative está vacío',
    'Field name is required': 'Falta el nombre del campo',
    'Field type is required': 'Falta el tipo del campo',
    'Target is required': 'Falta target',
    'Invalid target': 'Target inválido',
    'Invalid cardinality': 'Cardinalidad inválida',
    'Definition is empty': 'definition está vacío',
    'Command is required': 'Falta el comando',
    'Invalid when': 'Momento inválido',
    'At least one of layer or kind is required': 'Hace falta layer o kind',
    'Decision is required with reason or rejected_alternative': 'decision es obligatorio si hay reason o rejected_alternative',
    'Frontmatter is missing': 'Falta el frontmatter',
    'Filename does not match id': 'El nombre del archivo no coincide con el id',
    'File could not be read': 'No se pudo leer el archivo',
    'Source file does not exist': 'El archivo de la fuente no existe',
    '.premisa directory not found': 'No se encontró el directorio .premisa',
    'items directory not found': 'No se encontró el directorio de ítems',
    'Items directory could not be read': 'No se pudo leer el directorio de ítems',
    'Invalid input': 'Valor inválido',
    Required: 'Obligatorio',
  },
  en: {
    'Invalid when': 'Invalid moment',
    'Severity must be must or should': 'Severity must be must (Required) or should (Recommended)',
  },
}

const TYPE_NAME: Record<SupportedLanguage, Record<string, string>> = {
  es: {
    string: 'un texto',
    number: 'un número',
    array: 'una lista',
    object: 'un objeto',
    boolean: 'un booleano',
    null: 'null',
    undefined: 'undefined',
  },
  en: {
    string: 'string',
    number: 'number',
    array: 'array',
    object: 'object',
    boolean: 'boolean',
    null: 'null',
    undefined: 'undefined',
  },
}

const FORMAT_VALUE: Record<string, (lang: SupportedLanguage) => string> = {
  propuesto: (lang) => fileLabel(statusLabel(lang, 'propuesto'), 'propuesto'),
  confirmado: (lang) => fileLabel(statusLabel(lang, 'confirmado'), 'confirmado'),
  capa: (lang) => fileLabel(kindLabel(lang, 'capa'), 'capa'),
  patron: (lang) => fileLabel(kindLabel(lang, 'patron'), 'patron'),
  usar: (lang) => fileLabel(stanceLabel(lang, 'usar'), 'usar'),
  evitar: (lang) => fileLabel(stanceLabel(lang, 'evitar'), 'evitar'),
  commit: (lang) => fileLabel(whenLabel(lang, 'commit'), 'commit'),
  tarea: (lang) => fileLabel(whenLabel(lang, 'tarea'), 'tarea'),
  merge: (lang) => fileLabel(whenLabel(lang, 'merge'), 'merge'),
  must: (lang) => fileLabel(severityLabelFor('must', lang), 'must'),
  should: (lang) => fileLabel(severityLabelFor('should', lang), 'should'),
}

function fileLabel(label: string, fileValue: string): string {
  return label === fileValue ? fileValue : `${label} (${fileValue})`
}

function typeName(lang: SupportedLanguage, value: string): string {
  return TYPE_NAME[lang][value] ?? value
}

function optionList(value: string, lang: SupportedLanguage): string {
  const parts = value
    .split('|')
    .map((part) => part.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
    .map((part) => FORMAT_VALUE[part]?.(lang) ?? part)
  const or = lang === 'en' ? 'or' : 'o'
  if (parts.length <= 1) return parts[0] ?? ''
  if (parts.length === 2) return `${parts[0]} ${or} ${parts[1]}`
  return `${parts.slice(0, -1).join(', ')} ${or} ${parts.at(-1)}`
}

function presentPattern(message: string, lang: SupportedLanguage): string | undefined {
  const duplicate = /^Duplicate id (.+)$/.exec(message)
  if (duplicate) return lang === 'es' ? `Id duplicado ${duplicate[1]}` : message
  const selfRef = /^Reference (.+) points at itself$/.exec(message)
  if (selfRef) return lang === 'es' ? `La referencia ${selfRef[1]} apunta a sí misma` : message
  const missingRef = /^Reference (.+) does not exist$/.exec(message)
  if (missingRef) return lang === 'es' ? `La referencia ${missingRef[1]} no existe` : message
  const sourceLine = /^Source line (\d+) is past the end of the file$/.exec(message)
  if (sourceLine) return lang === 'es' ? `La línea ${sourceLine[1]} de la fuente queda fuera del archivo` : message
  const prefix = /^Prefix (.+) does not match type (.+)$/.exec(message)
  if (prefix) return lang === 'es' ? `El prefijo ${prefix[1]} no coincide con el tipo ${prefix[2]}` : message
  const unknown = /^Unrecognized keys?: (.+)$/.exec(message)
  if (unknown) return lang === 'es' ? `Clave no reconocida: ${unknown[1]}` : message
  const typed = /^Invalid input: expected ([a-z]+), received ([a-z]+)$/.exec(message)
  if (typed) {
    return lang === 'es'
      ? `Se esperaba ${typeName(lang, typed[1] ?? '')} y llegó ${typeName(lang, typed[2] ?? '')}`
      : message
  }
  const option = /^Invalid option: expected one of (.+)$/.exec(message)
  if (option) {
    return lang === 'es'
      ? `El valor tiene que ser uno de: ${optionList(option[1] ?? '', lang)}`
      : `The value must be one of: ${optionList(option[1] ?? '', lang)}`
  }
  if (message === 'Too small: expected string to have >=1 characters') {
    return lang === 'es' ? 'El texto no puede estar vacío' : message
  }
  if (message === 'Too small: expected array to have >=1 items') {
    return lang === 'es' ? 'La lista no puede estar vacía' : message
  }
  const discriminator = /^Invalid discriminator value\. Expected (.+)$/.exec(message)
  if (discriminator) {
    return lang === 'es' ? `El tipo tiene que ser ${optionList(discriminator[1] ?? '', lang)}` : message
  }
  const yaml = /^.+ at line (\d+), column (\d+):?$/.exec(message)
  if (yaml) return lang === 'es' ? `YAML inválido en la línea ${yaml[1]}, columna ${yaml[2]}` : message
  return undefined
}

/** UI copy of a check or schema message. CLI `premisa check` keeps the original English text. */
export function presentIssueMessage(message: string, lang: SupportedLanguage): string {
  const newline = message.indexOf('\n')
  if (newline !== -1) {
    const first = message.slice(0, newline)
    const rest = message.slice(newline)
    const translated = presentIssueMessage(first, lang)
    return translated === first ? message : `${translated}${rest}`
  }
  const exact = EXACT[lang][message]
  if (exact) return exact
  const prefixed = /^([A-Za-z0-9_.]+): (.+)$/.exec(message)
  if (prefixed) {
    const translated = presentIssueMessage(prefixed[2] ?? '', lang)
    if (translated !== prefixed[2]) return `${prefixed[1]}: ${translated}`
  }
  return presentPattern(message, lang) ?? message
}
