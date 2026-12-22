import type { SupportedLanguage } from './i18n'

const EXACT_ES: Record<string, string> = {
  'Invalid id': 'Id inválido',
  'Invalid source': 'Fuente inválida',
  'Title is required': 'Falta el título',
  'Invalid status': 'Estado inválido',
  'Severity must be must or should': 'severity tiene que ser must o should',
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
  'Required': 'Obligatorio',
}

const PATTERNS: { pattern: RegExp; es: (match: RegExpMatchArray) => string }[] = [
  { pattern: /^Duplicate id (.+)$/, es: (match) => `Id duplicado ${match[1]}` },
  { pattern: /^Reference (.+) points at itself$/, es: (match) => `La referencia ${match[1]} apunta a sí misma` },
  { pattern: /^Reference (.+) does not exist$/, es: (match) => `La referencia ${match[1]} no existe` },
  { pattern: /^Source line (\d+) is past the end of the file$/, es: (match) => `La línea ${match[1]} de la fuente queda fuera del archivo` },
  { pattern: /^Prefix (.+) does not match type (.+)$/, es: (match) => `El prefijo ${match[1]} no coincide con el tipo ${match[2]}` },
  { pattern: /^Unrecognized keys?: (.+)$/, es: (match) => `Clave no reconocida: ${match[1]}` },
  {
    pattern: /^Invalid input: expected ([a-z]+), received ([a-z]+)$/,
    es: (match) => `Se esperaba ${spanishType(match[1] ?? '')} y llegó ${spanishType(match[2] ?? '')}`,
  },
  {
    pattern: /^Invalid option: expected one of (.+)$/,
    es: (match) => `El valor tiene que ser uno de: ${optionList(match[1] ?? '')}`,
  },
  { pattern: /^Too small: expected string to have >=1 characters$/, es: () => 'El texto no puede estar vacío' },
  { pattern: /^Too small: expected array to have >=1 items$/, es: () => 'La lista no puede estar vacía' },
  {
    pattern: /^Invalid discriminator value\. Expected (.+)$/,
    es: (match) => `El tipo tiene que ser ${optionList(match[1] ?? '')}`,
  },
  {
    pattern: /^.+ at line (\d+), column (\d+):?$/,
    es: (match) => `YAML inválido en la línea ${match[1]}, columna ${match[2]}`,
  },
]

const TYPE_ES: Record<string, string> = {
  string: 'un texto',
  number: 'un número',
  array: 'una lista',
  object: 'un objeto',
  boolean: 'un booleano',
  null: 'null',
  undefined: 'undefined',
}

function spanishType(value: string): string {
  return TYPE_ES[value] ?? value
}

function optionList(value: string): string {
  const parts = value
    .split('|')
    .map((part) => part.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
  if (parts.length <= 1) return parts[0] ?? ''
  if (parts.length === 2) return `${parts[0]} o ${parts[1]}`
  return `${parts.slice(0, -1).join(', ')} o ${parts.at(-1)}`
}

/** UI copy of a check or schema message. CLI `premisa check` keeps the original English text. */
export function presentIssueMessage(message: string, lang: SupportedLanguage): string {
  if (lang === 'en') return message
  const newline = message.indexOf('\n')
  if (newline !== -1) {
    const first = message.slice(0, newline)
    const rest = message.slice(newline)
    const translated = presentIssueMessage(first, lang)
    return translated === first ? message : `${translated}${rest}`
  }
  const exact = EXACT_ES[message]
  if (exact) return exact
  const prefixed = /^([A-Za-z0-9_.]+): (.+)$/.exec(message)
  if (prefixed) {
    const translated = presentIssueMessage(prefixed[2] ?? '', lang)
    if (translated !== prefixed[2]) return `${prefixed[1]}: ${translated}`
  }
  for (const { pattern, es } of PATTERNS) {
    const match = pattern.exec(message)
    if (match) return es(match)
  }
  return message
}
