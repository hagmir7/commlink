import { ALL_DOCUMENT_TYPES } from '../constants/documentTypes'

const editableTypes = new Set(['text', 'table', 'number', 'amount', 'date'])

export function documentFreeFieldsUrl(docType, piece) {
  if (!ALL_DOCUMENT_TYPES.some((type) => type.type === docType) || !piece) {
    throw new Error('Type ou numéro de document invalide.')
  }
  return `/documents/${encodeURIComponent(docType)}/${encodeURIComponent(piece)}/info-libre`
}

export function readDocumentFreeFields(data) {
  if (
    !Array.isArray(data) ||
    data.some((field) => !field || typeof field.name !== 'string' || !field.name.trim()) ||
    new Set(data.map((field) => field.name)).size !== data.length
  ) {
    throw new Error('Réponse des informations libres invalide.')
  }
  return data
}

export const canEditFreeField = (field) => !field.isCalculable && editableTypes.has(field.type)

export function freeFieldOptions(field, value) {
  const options = (Array.isArray(field.options) ? field.options : []).map((option) =>
    option !== null && typeof option === 'object'
      ? {
          value: option.value ?? option.code,
          label: option.label ?? option.intitule ?? option.value
        }
      : { value: option, label: String(option) }
  )
  const valid = options.filter((option) => option.value !== null && option.value !== undefined)
  if (
    value !== null &&
    value !== undefined &&
    value !== '' &&
    !valid.some((o) => o.value === value)
  ) {
    // A saved value removed from configuration is visible, but cannot be selected again.
    valid.push({ value, label: String(value), disabled: true })
  }
  return valid
}

export function documentFreeFieldChanges(fields, values) {
  return Object.fromEntries(
    fields
      .filter(
        (field) =>
          canEditFreeField(field) &&
          Object.hasOwn(values, field.name) &&
          !Object.is(values[field.name], field.value)
      )
      .map((field) => [field.name, values[field.name]])
  )
}

export function validFreeFieldValue(field, value) {
  if (!canEditFreeField(field)) return false
  if (field.type === 'table') {
    return (
      typeof value === 'string' ||
      freeFieldOptions(field).some((option) => Object.is(option.value, value))
    )
  }
  if (field.type === 'number' || field.type === 'amount') {
    return typeof value === 'number' && Number.isFinite(value)
  }
  if (field.type === 'date') {
    return value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
  }
  return value === null || typeof value === 'string'
}
