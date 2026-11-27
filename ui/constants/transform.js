const DEVIS = 'DocumentTypeVenteDevis'
const COMMANDE = 'DocumentTypeVenteCommande'
const PREPA = 'DocumentTypeVentePrepaLivraison'
const LIVRAISON = 'DocumentTypeVenteLivraison'
const FACTURE = 'DocumentTypeVenteFacture'

// Chaîne des documents de vente, dans l'ordre du cycle de vente.
// target : valeur de l'enum TransformTarget attendue par l'API.
//          null = ce type ne peut pas être une cible de transformation.
export const DOCUMENT_CHAIN = [
  { label: 'Devis', value: DEVIS, target: null },
  { label: 'Bon de commande', value: COMMANDE, target: 'Commande' },
  { label: 'Préparation de livraison', value: PREPA, target: null },
  { label: 'Bon de livraison', value: LIVRAISON, target: 'Livraison' },
  { label: 'Facture', value: FACTURE, target: 'Facture' }
]

// Types sources acceptés par chaque cible.
// Miroir de TransformServices.AllowedSources (backend) : à garder synchronisé.
export const ALLOWED_SOURCES = {
  Commande: [DEVIS],
  Livraison: [DEVIS, COMMANDE, PREPA],
  Facture: [DEVIS, COMMANDE, PREPA, LIVRAISON]
}

// Cibles possibles pour un document source donné.
export const getAllowedTargets = (sourceType) =>
  DOCUMENT_CHAIN.filter(
    (entry) => entry.target && ALLOWED_SOURCES[entry.target]?.includes(sourceType)
  )

export const PURCHASE_TRANSFER_TARGETS = {
  PrepaCommandeAchat: {
    value: 'DocumentTypeAchatCommande',
    label: 'Préparation de commande',
    supported: true
  },
  CommandeAchat: {
    value: 'DocumentTypeAchatCommandeConf',
    label: 'Bon de commande',
    supported: true
  },
  LivraisonAchat: {
    value: 'DocumentTypeAchatLivraison',
    label: 'Bon de livraison',
    supported: true
  },
  FactureAchat: { value: 'DocumentTypeAchatFacture', label: 'Facture', supported: true },
  RetourAchat: { value: 'DocumentTypeAchatReprise', label: 'Bon de retour', supported: false },
  AvoirFinancierAchat: {
    value: 'DocumentTypeAchatAvoir',
    label: 'Bon d’avoir financier',
    supported: false
  },
  FactureRetourAchat: {
    value: 'DocumentTypeAchatFacture',
    label: 'Facture de retour',
    supported: false
  },
  FactureAvoirAchat: {
    value: 'DocumentTypeAchatFacture',
    label: 'Facture d’avoir',
    supported: false
  }
}

const purchaseRule = (target, supported = false) => ({ target, supported })
export const PURCHASE_TRANSFER_RULES = {
  DocumentTypeAchatDemande: [
    purchaseRule('PrepaCommandeAchat', true),
    purchaseRule('CommandeAchat'),
    purchaseRule('LivraisonAchat'),
    purchaseRule('FactureAchat')
  ],
  DocumentTypeAchatCommande: [
    purchaseRule('CommandeAchat', true),
    purchaseRule('LivraisonAchat', true),
    purchaseRule('FactureAchat')
  ],
  DocumentTypeAchatCommandeConf: [
    purchaseRule('LivraisonAchat', true),
    purchaseRule('FactureAchat')
  ],
  DocumentTypeAchatLivraison: [purchaseRule('FactureAchat', true)],
  DocumentTypeAchatReprise: [purchaseRule('FactureAvoirAchat')],
  DocumentTypeAchatAvoir: [purchaseRule('FactureAvoirAchat')],
  DocumentTypeAchatFacture: [
    purchaseRule('RetourAchat'),
    purchaseRule('AvoirFinancierAchat'),
    purchaseRule('FactureRetourAchat'),
    purchaseRule('FactureAvoirAchat')
  ],
  DocumentTypeAchatFactureCpta: [],
  DocumentTypeAchatArchive: []
}

// Purchase targets are loaded per document from the API, not inferred from sales rules.
export const canRequestTransfer = (sourceType) =>
  Object.hasOwn(PURCHASE_TRANSFER_RULES, sourceType)
    ? PURCHASE_TRANSFER_RULES[sourceType].length > 0
    : getAllowedTargets(sourceType).length > 0

// Type précédent de chaque document (restauration).
// Miroir de TransformServices.GetPreviousType (backend).
export const PREVIOUS_TYPE = {
  [COMMANDE]: DEVIS,
  [PREPA]: COMMANDE,
  [LIVRAISON]: PREPA,
  [FACTURE]: LIVRAISON
}

export const getTypeLabel = (value) =>
  DOCUMENT_CHAIN.find((entry) => entry.value === value)?.label ?? value

// Options affichées dans la fenêtre de transformation.
// Elles sont envoyées à l'API, mais TransformServices ne les utilise pas pour l'instant.
export const TRANSFORM_OPTIONS = [
  { key: 'conserverDevis', label: "Conserver le devis d'origine" },
  { key: 'majTaxes', label: 'Mettre à jour les taux de taxes' },
  { key: 'recalculerPrix', label: 'Recalculer le prix de vente' },
  { key: 'recalculerFrais', label: "Recalculer les frais d'expédition" },
  { key: 'appliquerBaremes', label: 'Appliquer les barèmes' }
]

export const DEFAULT_TRANSFORM_OPTIONS = Object.fromEntries(
  TRANSFORM_OPTIONS.map((option) => [option.key, false])
)
