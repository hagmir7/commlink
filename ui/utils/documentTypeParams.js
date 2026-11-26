import { ALL_DOCUMENT_TYPES } from '../constants/documentTypes'

export function documentTypeParams(type) {
  const selected = ALL_DOCUMENT_TYPES.find((item) => item.type === type)
  if (!selected) throw new Error('Type de document inconnu.')
  return { doType: selected.value, doDomaine: selected.domain }
}
