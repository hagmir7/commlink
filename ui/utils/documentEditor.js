import { ALL_DOCUMENT_TYPES } from '../constants/documentTypes'

export function documentEditorProfile(type) {
  const entry = ALL_DOCUMENT_TYPES.find((item) => item.type === type)
  if (!entry) return null
  return {
    ...entry,
    isPurchase: entry.domain === 1,
    partyLabel: entry.domain === 1 ? 'Fournisseur' : 'Client'
  }
}

export function normalizeDocumentParty(code, isPurchase = false) {
  const value = String(code ?? '')
    .trim()
    .toUpperCase()
  return isPurchase || !value || value.startsWith('CL') ? value : `CL${value}`
}

export function purchaseStatusValue(options, value, existingValue) {
  const selected = options.find((option) => String(option.value) === String(value))
  if (selected) return selected.name ?? selected.value
  // Keep a stored status when the options endpoint no longer offers its label.
  if (existingValue != null && String(value) === String(existingValue)) return existingValue
  throw new Error('Sélectionnez un statut d’achat valide.')
}
