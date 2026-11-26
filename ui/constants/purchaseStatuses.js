// SQL DO_Type / DO_Statut codes. Labels vary with the purchase document stage.
const PURCHASE_STATUS_LABELS = {
  10: { 0: 'Saisi', 1: 'Confirmé', 2: 'Accepté' },
  11: { 0: 'Saisi', 1: 'Confirmé', 2: 'Accepté' },
  12: { 0: 'Saisi', 1: 'Confirmé', 2: 'Envoyé' },
  13: { 0: 'Saisi', 1: 'Confirmé', 2: 'Réceptionné' },
  14: { 0: 'Saisi', 1: 'Confirmé', 2: 'Facturé' },
  15: { 0: 'Saisi', 1: 'Confirmé', 2: 'Facturé' },
  16: { 0: 'Saisi', 1: 'Confirmé', 2: 'À comptabiliser' },
  17: { 2: 'Comptabilisée' }
}

export function getPurchaseStatusOptions(doType, apiOptions = []) {
  const labels = PURCHASE_STATUS_LABELS[Number(doType)]
  // Archived purchase documents have no supplied status contract; keep API options.
  if (!labels) return apiOptions
  return Object.entries(labels).map(([code, label]) => ({
    ...apiOptions.find((option) => String(option.value) === code),
    value: Number(code),
    label
  }))
}
