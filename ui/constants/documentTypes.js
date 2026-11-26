export const DOCUMENT_TYPES = [
  {
    type: 'DocumentTypeVenteDevis',
    value: 0,
    label: 'Devis',
    code: 'DE',
    domain: 0,
    color: '#13c2c2'
  },
  {
    type: 'DocumentTypeVenteCommande',
    value: 1,
    label: 'Bon de commande',
    code: 'BC',
    domain: 0,
    color: '#1677ff'
  },
  {
    type: 'DocumentTypeVentePrepaLivraison',
    value: 2,
    label: 'Préparation de livraison',
    code: 'PL',
    domain: 0,
    color: '#722ed1'
  },
  {
    type: 'DocumentTypeVenteLivraison',
    value: 3,
    label: 'Bon de livraison',
    code: 'BL',
    domain: 0,
    color: '#52c41a'
  },
  {
    type: 'DocumentTypeVenteFacture',
    value: 6,
    label: 'Facture',
    code: 'FA',
    domain: 0,
    color: '#f5222d'
  },
  {
    type: 'DocumentTypeVenteReprise',
    value: 4,
    label: 'Bon de retour',
    code: 'BR',
    domain: 0,
    color: '#fa8c16'
  }
  // {
  //   type: 'DocumentTypeVenteAvoir',
  //   value: 50,
  //   label: "Bon d'avoir financier",
  //   code: 'BA',
  //   domain: 0,
  //   color: '#eb2f96'
  // },

  // {
  //   type: 'DocumentTypeVenteFactureCpta',
  //   value: 70,
  //   label: 'Facture comptabilisée',
  //   code: 'FC',
  //   domain: 0,
  //   color: '#8c8c8c'
  // }
]

export const PURCHASE_DOCUMENT_TYPES = [
  { type: 'DocumentTypeAchatDemande', value: 10, label: "Demande d'achat", code: 'DA' },
  { type: 'DocumentTypeAchatCommande', value: 11, label: 'Préparation de commande', code: 'PC' },
  { type: 'DocumentTypeAchatCommandeConf', value: 12, label: 'Bon de commande', code: 'BC' },
  { type: 'DocumentTypeAchatLivraison', value: 13, label: 'Bon de livraison', code: 'BL' },
  { type: 'DocumentTypeAchatReprise', value: 14, label: 'Bon de retour', code: 'BR' },
  { type: 'DocumentTypeAchatAvoir', value: 15, label: "Bon d'avoir financier", code: 'AV' },
  { type: 'DocumentTypeAchatFacture', value: 16, label: 'Facture', code: 'FA' },
  { type: 'DocumentTypeAchatFactureCpta', value: 17, label: 'Facture comptabilisée', code: 'FC' },
  { type: 'DocumentTypeAchatArchive', value: 18, label: 'Document archivé', code: 'AR' }
].map((type) => ({ ...type, domain: 1 }))

export const ALL_DOCUMENT_TYPES = [...DOCUMENT_TYPES, ...PURCHASE_DOCUMENT_TYPES]

// Default landing type, per your spec (documents?type=DocumentTypeVenteDevis)
export const DEFAULT_DOCUMENT_TYPE = DOCUMENT_TYPES.find((t) => t.value === 0)

export const STATUT_COLORS = {
  Confirmé: 'green',
  'A préparer': 'orange',
  Saisie: 'blue',
  Facturé: 'purple',
  Annulé: 'red',
  Clôturé: 'default'
}

export const FIELD_LABELS = {
  reference: 'Référence',
  client: 'Client',
  date: 'Date',
  dateLivraison: 'Date livraison',
  statut: 'Statut',
  expedition: 'Expédition',
  type: 'Type',
  souche: 'Souche'
}

export const REQUIRED_FIELDS = Object.keys(FIELD_LABELS)

export const DEFAULT_STATUT = {
  name: 'DocumentStatutTypeSaisie',
  value: 0,
  label: 'Saisi'
}

export const SOUCHE_OPTIONS = [
  { value: 'Souche A', label: 'Souche A' },
  { value: 'Souche B', label: 'Souche B' }
]

// Livraison
export const Livraison = [
  { value: 'En gare', label: 'En gare' },
  { value: 'À domicile', label: 'À domicile' }
]

// Nature de Marchandises
export const NatureMarchandises = [
  { value: 'Normale', label: 'Normale' },
  { value: 'Fragile', label: 'Fragile' },
  { value: 'Trés Fragile', label: 'Trés Fragile' }
]

// Type
export const TYPE_OPTIONS = [
  { value: 'Cuisine', label: 'Cuisine' },
  { value: 'Placard', label: 'Placard' },
  { value: 'Laca', label: 'Laca' },
  { value: 'Stock', label: 'Stock' },
  { value: 'Polilaminado', label: 'Polilaminado' },
  { value: 'Parquet', label: 'Parquet' }
]

// Messagerie
export const Messagerie = [
  { value: 'Express', label: 'Express' },
  { value: 'Simple', label: 'Simple' }
]

export const DATE_LIVRAISON_STATUT_OPTIONS = [{ value: 'Prévue', label: 'Prévue' }]
