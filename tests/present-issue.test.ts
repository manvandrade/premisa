import { describe, expect, it } from 'vitest'
import { presentIssueMessage } from '../src/core/present-issue'

describe('presentIssueMessage', () => {
  it('keeps English check and schema messages in English', () => {
    expect(presentIssueMessage('Duplicate id BR-001', 'en')).toBe('Duplicate id BR-001')
    expect(presentIssueMessage('when: Invalid when', 'en')).toBe('when: Invalid moment')
    expect(presentIssueMessage('Reference DT-999 does not exist', 'en')).toBe('Reference DT-999 does not exist')
  })

  it('translates check and schema messages to Spanish', () => {
    expect(presentIssueMessage('Duplicate id BR-001', 'es')).toBe('Id duplicado BR-001')
    expect(presentIssueMessage('when: Invalid when', 'es')).toBe('when: Momento inválido')
    expect(presentIssueMessage('Reference DT-999 does not exist', 'es')).toBe('La referencia DT-999 no existe')
    expect(presentIssueMessage('Source file does not exist', 'es')).toBe('El archivo de la fuente no existe')
    expect(presentIssueMessage('Frontmatter is missing', 'es')).toBe('Falta el frontmatter')
    expect(presentIssueMessage('Title is required', 'es')).toBe('Falta el título')
  })

  it('translates Zod and YAML messages that the Spanish UI would otherwise show in English', () => {
    expect(presentIssueMessage('Invalid input: expected number, received string', 'es')).toBe('Se esperaba un número y llegó un texto')
    expect(presentIssueMessage('Invalid input: expected string, received number', 'es')).toBe('Se esperaba un texto y llegó un número')
    expect(presentIssueMessage('Invalid input: expected array, received string', 'es')).toBe('Se esperaba una lista y llegó un texto')
    expect(presentIssueMessage('Invalid input: expected object, received null', 'es')).toBe('Se esperaba un objeto y llegó null')
    expect(presentIssueMessage('Invalid option: expected one of "capa"|"patron"', 'es')).toBe('El valor tiene que ser uno de: capa o patrón (patron)')
    expect(presentIssueMessage('Invalid option: expected one of "capa"|"patron"', 'en')).toBe('The value must be one of: layer (capa) or pattern (patron)')
    expect(presentIssueMessage('Too small: expected string to have >=1 characters', 'es')).toBe('El texto no puede estar vacío')
    expect(presentIssueMessage('Too small: expected array to have >=1 items', 'es')).toBe('La lista no puede estar vacía')
    expect(presentIssueMessage("Invalid discriminator value. Expected 'BR' | 'AR' | 'DT' | 'HR'", 'es')).toBe('El tipo tiene que ser BR, AR, DT o HR')
    expect(presentIssueMessage('yaml: Missing closing "quote at line 2, column 21:\n\ntitle: "unterminated', 'es')).toBe(
      'yaml: YAML inválido en la línea 2, columna 21\n\ntitle: "unterminated',
    )
    expect(presentIssueMessage('Invalid input: expected number, received string', 'en')).toBe('Invalid input: expected number, received string')
    expect(presentIssueMessage('Severity must be must or should', 'en')).toBe('Severity must be must (Required) or should (Recommended)')
  })
})
