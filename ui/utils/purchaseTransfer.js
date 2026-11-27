import { PURCHASE_DOCUMENT_TYPES } from '../constants/documentTypes'

import { PURCHASE_TRANSFER_RULES, PURCHASE_TRANSFER_TARGETS } from '../constants/transform'

export const PURCHASE_TRANSFER_STATUS_NAMES = [
  'DocumentStatutTypeSaisie',
  'DocumentStatutTypeConfirme',
  'DocumentStatutTypeAPrepare'
]

export const canTransferPurchaseTarget = (entry, hasLines = false, sourceType) =>
  !!entry?.available &&
  (!hasLines || entry.supportsSelectedLines !== false) &&
  (!sourceType ||
    !!PURCHASE_TRANSFER_RULES[sourceType]?.some(
      (rule) => rule.target === entry.target && rule.supported
    ))

export function canTransferPurchaseToExisting(sourceType, entry, hasLines = false) {
  if (hasLines || !canTransferPurchaseTarget(entry, false, sourceType)) return false
  return (
    entry.supportsExistingDestination ??
    (sourceType === 'DocumentTypeAchatCommande' && entry.target === 'CommandeAchat')
  )
}

// This is a display outline, not a substitute for the API's executable targets.
export function purchaseTransferChoices(sourceType, entries, hasLines = false) {
  return (PURCHASE_TRANSFER_RULES[sourceType] ?? []).map((rule) => {
    const definition = PURCHASE_TRANSFER_TARGETS[rule.target]
    const entry = entries.find((entry) => entry.target === rule.target)
    return {
      value: definition.value,
      label: entry?.label || definition.label,
      key: rule.target,
      target: rule.target,
      available: rule.supported && canTransferPurchaseTarget(entry, hasLines, sourceType),
      unavailableReason:
        entry?.unavailableReason ||
        (hasLines && entry?.supportsSelectedLines === false
          ? 'Cette cible ne permet pas le transfert des lignes sélectionnées.'
          : undefined)
    }
  })
}

export function purchaseTransferTargets(data, sourceType) {
  if (!Array.isArray(data)) throw new Error('Réponse des cibles de transformation invalide.')
  const targets = data.map((entry) => {
    const type = PURCHASE_DOCUMENT_TYPES.find((type) => type.type === entry?.documentType)
    if (!type || typeof entry?.target !== 'string' || !entry.target.trim()) {
      throw new Error(
        `Cible de transformation d’achat invalide : ${entry?.target ?? 'cible absente'} / ${entry?.documentType ?? 'type absent'}.`
      )
    }
    const definition = PURCHASE_TRANSFER_TARGETS[entry.target]
    if (definition && definition.value !== type.type) {
      throw new Error(
        `Le type de destination ${type.type} ne correspond pas à la cible ${entry.target}.`
      )
    }
    const available =
      definition?.supported === true &&
      entry.supported !== false &&
      entry.executionMode !== 'Unavailable' &&
      (!sourceType ||
        !!PURCHASE_TRANSFER_RULES[sourceType]?.some(
          (rule) => rule.target === entry.target && rule.supported
        ))
    const capabilities = {}
    for (const key of ['supportsSelectedLines', 'supportsExistingDestination']) {
      if (entry[key] == null) continue
      if (typeof entry[key] !== 'boolean')
        throw new Error(`Capacité de transformation invalide : ${key}.`)
      capabilities[key] = entry[key]
    }
    if (
      ['PrepaCommandeAchat', 'FactureAchat'].includes(entry.target) &&
      entry.supportsSelectedLines == null
    ) {
      capabilities.supportsSelectedLines = false
    }
    return {
      target: entry.target,
      value: type.type,
      label: entry.label || type.label,
      available,
      ...capabilities,
      ...(typeof entry.executionMode === 'string' && { executionMode: entry.executionMode }),
      ...(!available && {
        unavailableReason:
          entry.unavailableReason || 'Cette transformation n’est pas prise en charge.'
      })
    }
  })
  if (new Set(targets.map((entry) => entry.target)).size !== targets.length) {
    throw new Error('Cibles de transformation dupliquées.')
  }
  return targets
}

export function purchaseTransferPositions(lines) {
  const positions = lines.map((line) => (typeof line === 'object' ? line?.position : line))
  if (
    positions.some((position) => !Number.isInteger(position) || position < 1) ||
    new Set(positions).size !== positions.length
  ) {
    throw new Error(
      'Les positions doivent être distinctes et correspondre à l’ordre courant des lignes.'
    )
  }
  return positions
}

export function purchaseTransferParameters({ statut, date } = {}) {
  const parameters = {}
  if (statut !== null && statut !== undefined) {
    if (![0, 1, 2, ...PURCHASE_TRANSFER_STATUS_NAMES].includes(statut)) {
      throw new Error('Statut de destination invalide.')
    }
    parameters.statut = statut
  }
  if (date !== null && date !== undefined && date !== '') {
    const parsed =
      typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? new Date(`${date}T00:00:00Z`)
        : null
    if (
      !parsed ||
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) {
      throw new Error('Date de destination invalide.')
    }
    parameters.date = date
  }
  return parameters
}

export function purchaseTransferWarnings(data) {
  const warnings = typeof data?.warnings === 'string' ? [data.warnings] : data?.warnings
  if (!Array.isArray(warnings)) return []
  return warnings
    .map((warning) =>
      typeof warning === 'string'
        ? warning
        : warning?.message || warning?.detail || 'Vérifiez le statut du document de destination.'
    )
    .filter(Boolean)
}

export function purchaseTransferPayload(target, lines, settings) {
  if (!target) throw new Error('Sélectionnez une cible de transformation.')
  const parameters = purchaseTransferParameters(settings)
  return lines.length ? { positions: purchaseTransferPositions(lines), target } : parameters
}
