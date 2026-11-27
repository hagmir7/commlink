const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { test } = require('node:test')
const esbuild = require('esbuild')

async function load(file, testApi) {
  const { outputFiles } = await esbuild.build({
    entryPoints: [path.join(__dirname, '../ui', file)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    plugins: [
      {
        name: 'mock-business-api',
        setup(build) {
          build.onLoad({ filter: /[\\/]utils[\\/]api\.jsx$/ }, () => ({
            contents: 'export const api = globalThis.testApi',
            loader: 'js'
          }))
        }
      }
    ]
  })
  const loaded = { exports: {} }
  vm.runInNewContext(outputFiles[0].text, { module: loaded, exports: loaded.exports, testApi })
  return loaded.exports
}

const utility = load('utils/purchaseTransfer.js')
const chain = load('constants/transform.js')
const sample = [
  {
    target: 'CommandeAchat',
    documentType: 'DocumentTypeAchatCommandeConf',
    label: 'Commande fournisseur confirmée'
  },
  {
    target: 'LivraisonAchat',
    documentType: 'DocumentTypeAchatLivraison',
    label: 'Bon de réception'
  }
]
const plain = (value) => JSON.parse(JSON.stringify(value))

test('purchase targets use the exact API codes, destination types and labels', async () => {
  const { purchaseTransferTargets } = await utility
  assert.deepEqual(
    plain(purchaseTransferTargets(sample)),
    sample.map((entry) => ({
      target: entry.target,
      value: entry.documentType,
      label: entry.label,
      available: true
    }))
  )
  assert.deepEqual(plain(purchaseTransferTargets([])), [])
  for (const invalid of [
    {},
    [null],
    [{ target: 'Commande', documentType: 'DocumentTypeVenteCommande' }],
    [...sample, sample[0]]
  ]) {
    assert.throws(() => purchaseTransferTargets(invalid))
  }
})

test('purchase transfers omit destination status and sales options; lines use distinct Sage positions', async () => {
  const { purchaseTransferPayload } = await utility
  assert.deepEqual(plain(purchaseTransferPayload('CommandeAchat', [])), {})
  assert.deepEqual(plain(purchaseTransferPayload('CommandeAchat', [1, { position: 3, id: 999 }])), {
    positions: [1, 3],
    target: 'CommandeAchat'
  })
  for (const positions of [[0], [1, 1], ['1'], [1.5], [{ id: 100 }], [null]]) {
    assert.throws(() => purchaseTransferPayload('CommandeAchat', positions))
  }
})

test('Sage-style target outline keeps unsupported operations visible but disabled', async () => {
  const { purchaseTransferChoices, purchaseTransferTargets } = await utility
  const entries = purchaseTransferTargets(sample)
  for (const type of ['DocumentTypeAchatDemande', 'DocumentTypeAchatCommande']) {
    const choices = plain(purchaseTransferChoices(type, entries))
    assert.deepEqual(
      choices.map((entry) => entry.target),
      type === 'DocumentTypeAchatDemande'
        ? ['PrepaCommandeAchat', 'CommandeAchat', 'LivraisonAchat', 'FactureAchat']
        : ['CommandeAchat', 'LivraisonAchat', 'FactureAchat']
    )
    assert.deepEqual(
      choices.map((entry) => entry.available),
      type === 'DocumentTypeAchatDemande' ? [false, false, false, false] : [true, true, false]
    )
  }
  const invoice = plain(purchaseTransferChoices('DocumentTypeAchatFacture', []))
  assert.deepEqual(
    invoice.map((entry) => entry.label),
    ['Bon de retour', 'Bon d’avoir financier', 'Facture de retour', 'Facture d’avoir']
  )
  assert.equal(
    invoice.some((entry) => entry.available),
    false
  )
  assert.equal(purchaseTransferChoices('DocumentTypeAchatReprise', [])[0].available, false)
  assert.equal(
    purchaseTransferTargets([
      { target: 'FactureAchat', documentType: 'DocumentTypeAchatFacture', supported: false }
    ])[0].available,
    false
  )
})

test('every purchase source follows the supplied target matrix even when the API advertises extra capabilities', async () => {
  const { PURCHASE_TRANSFER_TARGETS, canRequestTransfer } = await chain
  const { purchaseTransferTargets, purchaseTransferChoices } = await utility
  const rows = [
    [
      'DocumentTypeAchatDemande',
      ['PrepaCommandeAchat', 'CommandeAchat', 'LivraisonAchat', 'FactureAchat'],
      ['PrepaCommandeAchat']
    ],
    [
      'DocumentTypeAchatCommande',
      ['CommandeAchat', 'LivraisonAchat', 'FactureAchat'],
      ['CommandeAchat', 'LivraisonAchat']
    ],
    ['DocumentTypeAchatCommandeConf', ['LivraisonAchat', 'FactureAchat'], ['LivraisonAchat']],
    ['DocumentTypeAchatLivraison', ['FactureAchat'], ['FactureAchat']],
    ['DocumentTypeAchatReprise', ['FactureAvoirAchat'], []],
    ['DocumentTypeAchatAvoir', ['FactureAvoirAchat'], []],
    [
      'DocumentTypeAchatFacture',
      ['RetourAchat', 'AvoirFinancierAchat', 'FactureRetourAchat', 'FactureAvoirAchat'],
      []
    ],
    ['DocumentTypeAchatFactureCpta', [], []],
    ['DocumentTypeAchatArchive', [], []]
  ]
  const data = Object.entries(PURCHASE_TRANSFER_TARGETS).map(([target, definition]) => ({
    target,
    documentType: definition.value,
    label: definition.label,
    supported: true,
    executionMode: 'NativeTransformation',
    supportsSelectedLines: true,
    supportsExistingDestination: true
  }))
  for (const [source, targets, executable] of rows) {
    const entries = purchaseTransferTargets(data, source)
    const choices = purchaseTransferChoices(source, entries)
    assert.deepEqual(
      Array.from(choices, (choice) => choice.target),
      targets
    )
    assert.deepEqual(
      Array.from(
        entries.filter((entry) => entry.available),
        (entry) => entry.target
      ),
      executable
    )
    assert.equal(canRequestTransfer(source), targets.length > 0)
  }
})

test('demande transfers use PrepaCommandeAchat and navigate to the preparation type', async () => {
  const state = await transferContext({
    currentDocumentType: 'DocumentTypeAchatDemande',
    selected: {
      target: 'PrepaCommandeAchat',
      value: 'DocumentTypeAchatCommande',
      available: true
    }
  })
  await state.context.transfer()
  assert.equal(state.calls[0].name, 'transformDocument')
  assert.equal(state.calls[0].args[0], 'DocumentTypeAchatDemande')
  assert.equal(state.calls[0].args[2], 'PrepaCommandeAchat')
  assert.equal(state.navigations[0][0], '/documents/D%2F2?documentType=DocumentTypeAchatCommande')
  const blocked = await transferContext({ currentDocumentType: 'DocumentTypeAchatDemande' })
  await blocked.context.transfer()
  assert.equal(blocked.calls.length, 0)
})

test('purchase delivery notes can become invoices with an empty body and the invoice destination type', async () => {
  const {
    purchaseTransferTargets,
    purchaseTransferChoices,
    canTransferPurchaseTarget,
    canTransferPurchaseToExisting
  } = await utility
  const [entry] = purchaseTransferTargets(
    [
      {
        target: 'FactureAchat',
        documentType: 'DocumentTypeAchatFacture',
        label: 'Facture',
        supported: true
      }
    ],
    'DocumentTypeAchatLivraison'
  )
  assert.equal(entry.available, true)
  assert.equal(purchaseTransferChoices('DocumentTypeAchatLivraison', [entry])[0].available, true)
  assert.equal(canTransferPurchaseTarget(entry, true, 'DocumentTypeAchatLivraison'), false)
  assert.equal(canTransferPurchaseToExisting('DocumentTypeAchatLivraison', entry), false)
  const state = await transferContext({
    currentDocumentType: 'DocumentTypeAchatLivraison',
    selected: entry
  })
  await state.context.transfer()
  assert.equal(state.calls[0].name, 'transformDocument')
  assert.equal(state.calls[0].args[0], 'DocumentTypeAchatLivraison')
  assert.equal(state.calls[0].args[2], 'FactureAchat')
  assert.deepEqual(plain(state.calls[0].args[3]), {})
  assert.equal(state.navigations[0][0], '/documents/D%2F2?documentType=DocumentTypeAchatFacture')
})

test('unsupported purchase targets do not block supported choices or become executable', async () => {
  const { purchaseTransferTargets, purchaseTransferChoices } = await utility
  const entries = purchaseTransferTargets([
    ...sample,
    {
      target: 'FactureAchat',
      documentType: 'DocumentTypeAchatFacture',
      label: 'Facture',
      supported: false
    },
    { target: 'PreparationAchat', documentType: 'DocumentTypeAchatCommande', label: 'Préparation' }
  ])
  assert.deepEqual(
    plain(entries.filter((entry) => entry.available)),
    plain(purchaseTransferTargets(sample))
  )
  const choices = purchaseTransferChoices('DocumentTypeAchatCommande', entries)
  assert.equal(choices.find((entry) => entry.label === 'Facture').available, false)
  assert.throws(
    () =>
      purchaseTransferTargets([
        { target: 'CommandeAchat', documentType: 'DocumentTypeAchatLivraison' }
      ]),
    /ne correspond pas/
  )
})

test('API supported flags and unavailable reasons are honored without confusing enum codes with SQL types', async () => {
  const { purchaseTransferTargets, purchaseTransferChoices } = await utility
  const reason = 'La facturation achat nécessite Sage Objets Métiers 9.00 ou supérieur.'
  const entries = purchaseTransferTargets([
    { ...sample[0], supported: true, documentTypeCode: 110, domaine: 1, doType: 12 },
    { ...sample[1], supported: true, documentTypeCode: 120, domaine: 1, doType: 13 },
    {
      target: 'FactureAchat',
      documentType: 'DocumentTypeAchatFacture',
      label: 'Facture',
      documentTypeCode: 150,
      domaine: 1,
      doType: 16,
      supported: false,
      unavailableReason: reason
    }
  ])
  assert.equal(entries.length, 3)
  assert.equal(entries[0].value, 'DocumentTypeAchatCommandeConf')
  assert.deepEqual(
    Array.from(entries, (entry) => entry.available),
    [true, true, false]
  )
  const choices = purchaseTransferChoices('DocumentTypeAchatCommande', entries)
  const invoice = choices.find((entry) => entry.target === 'FactureAchat')
  assert.equal(invoice.available, false)
  assert.equal(invoice.unavailableReason, reason)
  const disabled = purchaseTransferTargets([
    { ...sample[0], supported: false, unavailableReason: 'Indisponible' }
  ])
  assert.equal(disabled[0].available, false)
  assert.equal(
    purchaseTransferChoices('DocumentTypeAchatCommande', disabled).some((entry) => entry.available),
    false
  )
})

test('optional destination settings preserve Sage defaults and reject unsupported status/date values', async () => {
  const { purchaseTransferParameters, purchaseTransferPayload } = await utility
  assert.deepEqual(plain(purchaseTransferParameters({ statut: null, date: null })), {})
  assert.deepEqual(plain(purchaseTransferParameters({ statut: 0, date: '2026-11-26' })), {
    statut: 0,
    date: '2026-11-26'
  })
  const settings = {
    statut: 'DocumentStatutTypeAPrepare',
    date: '2026-11-26',
    souche: 'Souche A',
    options: {},
    status: 2
  }
  assert.deepEqual(plain(purchaseTransferPayload('CommandeAchat', [], settings)), {
    statut: 'DocumentStatutTypeAPrepare',
    date: '2026-11-26'
  })
  assert.deepEqual(plain(purchaseTransferPayload('CommandeAchat', [1], settings)), {
    target: 'CommandeAchat',
    positions: [1]
  })
  for (const invalid of [
    { statut: 3 },
    { statut: 'Saisi' },
    { date: '261126' },
    { date: '2026-02-30' }
  ]) {
    assert.throws(() => purchaseTransferParameters(invalid))
  }
})

test('purchase entry points request API targets while sales rules remain unchanged', async () => {
  const { canRequestTransfer, getAllowedTargets } = await chain
  assert.equal(canRequestTransfer('DocumentTypeAchatCommande'), true)
  assert.equal(canRequestTransfer('DocumentTypeAchatCommandeConf'), true)
  assert.equal(canRequestTransfer('DocumentTypeAchatLivraison'), true)
  assert.deepEqual(plain(getAllowedTargets('DocumentTypeAchatCommande')), [])
  assert.equal(getAllowedTargets('DocumentTypeVenteDevis').length, 3)
  assert.equal(canRequestTransfer('DocumentTypeVenteFacture'), false)
  assert.equal(canRequestTransfer('Unknown'), false)
})

test('API requests encode pieces and preserve target/status/existing-destination contracts', async () => {
  const calls = []
  const api = await load(
    'api/transformApi.js',
    Object.fromEntries(
      ['get', 'post', 'patch'].map((method) => [
        method,
        async (...args) => {
          calls.push({ method, args })
          return { data: sample }
        }
      ])
    )
  )
  const type = 'DocumentTypeAchatCommande'
  const signal = new AbortController().signal
  await api.getTransferTargets(type, 'S/1', signal)
  await api.acceptPurchasePreparation('S/1', signal)
  await api.transformDocument(type, 'S/1', 'CommandeAchat', {}, signal)
  await api.transformPurchaseLines(
    type,
    'S/1',
    { positions: [1], target: 'CommandeAchat' },
    {
      statut: 'DocumentStatutTypeAPrepare',
      date: '2026-11-26'
    },
    signal
  )
  await api.transformIntoExisting(
    type,
    'S/1',
    'CommandeAchat',
    'DocumentTypeAchatCommandeConf',
    'D/2',
    signal
  )
  assert.equal(calls[0].args[0], `documents/${type}/S%2F1/transform/targets`)
  assert.equal(calls[0].args[1].signal, signal)
  assert.deepEqual(plain(calls[1].args[1]), { statut: 'DocumentStatutTypeAPrepare' })
  assert.equal(calls[2].args[0], `documents/${type}/S%2F1/transform`)
  assert.deepEqual(plain(calls[2].args[1]), {})
  assert.equal(calls[2].args[2].params.target, 'CommandeAchat')
  assert.equal(calls[3].args[0], `documents/${type}/S%2F1/transform/lines`)
  assert.deepEqual(plain(calls[3].args[1]), { positions: [1], target: 'CommandeAchat' })
  assert.deepEqual(plain(calls[3].args[2].params), {
    statut: 'DocumentStatutTypeAPrepare',
    date: '2026-11-26'
  })
  assert.equal(calls[4].args[0], `documents/${type}/S%2F1/transform/existing`)
  assert.equal(calls[4].args[1], undefined)
  assert.deepEqual(plain(calls[4].args[2].params), {
    target: 'CommandeAchat',
    destinationType: 'DocumentTypeAchatCommandeConf',
    destinationPiece: 'D/2'
  })
})

async function transferContext(overrides = {}) {
  const {
    canTransferPurchaseTarget,
    canTransferPurchaseToExisting,
    purchaseTransferPayload,
    purchaseTransferParameters,
    purchaseTransferWarnings
  } = await utility
  const { parseTransferResult } = await load('api/transformApi.js', {})
  const calls = [],
    refreshes = [],
    navigations = [],
    notices = []
  const context = {
    mutation: { current: null },
    AbortController,
    selected: { target: 'CommandeAchat', value: 'DocumentTypeAchatCommandeConf', available: true },
    piece: 'S/1',
    currentDocumentType: 'DocumentTypeAchatCommande',
    state: { loading: false, error: null },
    lignes: [],
    hasLines: false,
    mode: 'new',
    destinationPiece: 'D/2',
    destinationStatut: undefined,
    destinationDate: null,
    openDocument: true,
    canUseExisting: true,
    canTransferPurchaseTarget,
    canTransferPurchaseToExisting,
    purchaseTransferPayload,
    purchaseTransferParameters,
    purchaseTransferWarnings,
    parseTransferResult,
    setBusy: () => {},
    setOpen: () => {},
    navigateOnSuccess: true,
    navigate: (...args) => navigations.push(args),
    onTransferred: (...args) => refreshes.push(args),
    message: Object.fromEntries(
      ['error', 'success', 'warning'].map((level) => [
        level,
        (text) => notices.push({ level, text })
      ])
    ),
    errorText: (error) => error.response?.data?.message || error.message,
    ...Object.fromEntries(
      ['transformDocument', 'transformPurchaseLines', 'transformIntoExisting'].map((name) => [
        name,
        async (...args) => {
          calls.push({ name, args })
          return { data: { resultat: 'D/2' } }
        }
      ])
    ),
    ...overrides
  }
  const source = fs.readFileSync(
    path.join(__dirname, '../ui/components/PurchaseTransfer.jsx'),
    'utf8'
  )
  const start = source.indexOf('  const transfer = async () => {')
  const end = source.indexOf('\n  return (', start)
  vm.runInNewContext(source.slice(start, end) + '\nglobalThis.transfer = transfer', context)
  return { context, calls, refreshes, navigations, notices }
}

test('whole transfer consumes source and navigates to the returned purchase piece without refetching source', async () => {
  const state = await transferContext()
  await state.context.transfer()
  assert.equal(state.calls[0].name, 'transformDocument')
  assert.deepEqual(plain(state.calls[0].args[3]), {})
  assert.deepEqual(state.refreshes, [['S/1']])
  assert.equal(
    state.navigations[0][0],
    '/documents/D%2F2?documentType=DocumentTypeAchatCommandeConf'
  )
})

test('selected lines refresh the source and existing-order transfers use the dedicated endpoint', async () => {
  const lines = await transferContext({ lignes: [1, 3], hasLines: true })
  await lines.context.transfer()
  assert.equal(lines.calls[0].name, 'transformPurchaseLines')
  assert.deepEqual(plain(lines.calls[0].args[2]), { positions: [1, 3], target: 'CommandeAchat' })
  assert.deepEqual(lines.refreshes, [[]])
  assert.deepEqual(lines.navigations, [])
  const existing = await transferContext({ mode: 'existing' })
  await existing.context.transfer()
  assert.equal(existing.calls[0].name, 'transformIntoExisting')
  assert.equal(existing.calls[0].args[3], 'DocumentTypeAchatCommandeConf')
  assert.equal(existing.calls[0].args[4], 'D/2')
})

test('Sage purchase invoicing rejection leaves the source and selection intact', async () => {
  const state = await transferContext({
    transformDocument: async () => {
      throw { response: { data: { message: 'Sage 7.20: FactureAchat indisponible' } } }
    }
  })
  await state.context.transfer()
  assert.deepEqual(state.refreshes, [])
  assert.deepEqual(state.navigations, [])
  assert.equal(state.notices[0].text, 'Sage 7.20: FactureAchat indisponible')
  assert.equal(state.context.mutation.current, null)
})

test('partial transfers refresh the source without marking it consumed', async () => {
  const state = await transferContext({
    transformDocument: async () => ({
      data: { resultat: 'PARTIAL', nonTransferred: [{ articleRef: 'A', residualQuantity: 1 }] }
    })
  })
  await state.context.transfer()
  assert.deepEqual(state.refreshes, [[]])
  assert.deepEqual(state.navigations, [])
  assert.equal(state.notices[0].level, 'warning')
})

test('duplicate submissions and canceled mutation replies cannot update the UI', async () => {
  let resolve
  let requests = 0
  const state = await transferContext({
    transformDocument: () => {
      requests += 1
      return new Promise((done) => {
        resolve = done
      })
    }
  })
  const first = state.context.transfer()
  await state.context.transfer()
  assert.equal(requests, 1)
  state.context.mutation.current.abort()
  resolve({ data: { resultat: 'LATE' } })
  await first
  assert.deepEqual(state.refreshes, [])
  assert.deepEqual(state.navigations, [])
  assert.deepEqual(state.notices, [])
})

test('whole transfers send destination settings in JSON and line transfers send them as query parameters', async () => {
  const settings = { destinationStatut: 0, destinationDate: { format: () => '2026-11-26' } }
  const whole = await transferContext(settings)
  await whole.context.transfer()
  assert.deepEqual(plain(whole.calls[0].args[3]), { statut: 0, date: '2026-11-26' })
  const lines = await transferContext({ ...settings, hasLines: true, lignes: [1] })
  await lines.context.transfer()
  assert.deepEqual(plain(lines.calls[0].args[2]), { positions: [1], target: 'CommandeAchat' })
  assert.deepEqual(plain(lines.calls[0].args[3]), { statut: 0, date: '2026-11-26' })
})

test('post-transformation status warnings are surfaced without repeating a successful transfer', async () => {
  const state = await transferContext({
    transformDocument: async () => ({
      data: { resultat: 'CREATED', warnings: ['Statut de destination non appliqué.'] }
    })
  })
  await state.context.transfer()
  assert.equal(state.notices[0].level, 'warning')
  assert.equal(state.notices[0].text, 'Statut de destination non appliqué.')
  assert.deepEqual(state.refreshes, [['S/1']])
})

test('open-document preference returns a consumed editor to the purchase list when unchecked', async () => {
  const state = await transferContext({ openDocument: false })
  await state.context.transfer()
  assert.equal(state.navigations[0][0], '/documents-achat')
})

test('new API capabilities control selected lines, existing destinations and unavailable execution', async () => {
  const {
    purchaseTransferTargets,
    purchaseTransferChoices,
    canTransferPurchaseTarget,
    canTransferPurchaseToExisting
  } = await utility
  const entries = purchaseTransferTargets([
    {
      ...sample[0],
      executionMode: 'NativeTransformation',
      supportsSelectedLines: false,
      supportsExistingDestination: false
    },
    {
      ...sample[1],
      executionMode: 'NativeTransformation',
      supportsSelectedLines: true,
      supportsExistingDestination: true
    },
    {
      target: 'FactureAchat',
      documentType: 'DocumentTypeAchatFacture',
      supported: false,
      executionMode: 'Unavailable',
      supportsSelectedLines: false,
      supportsExistingDestination: false
    }
  ])
  assert.equal(entries[0].executionMode, 'NativeTransformation')
  assert.equal(canTransferPurchaseTarget(entries[0]), true)
  assert.equal(canTransferPurchaseTarget(entries[0], true), false)
  assert.equal(canTransferPurchaseToExisting('DocumentTypeAchatCommande', entries[0]), false)
  assert.equal(canTransferPurchaseToExisting('DocumentTypeAchatCommandeConf', entries[1]), true)
  assert.equal(
    canTransferPurchaseToExisting('DocumentTypeAchatCommandeConf', entries[1], true),
    false
  )
  const choices = purchaseTransferChoices('DocumentTypeAchatCommande', entries, true)
  assert.equal(choices.find((entry) => entry.target === 'CommandeAchat').available, false)
  assert.match(
    choices.find((entry) => entry.target === 'CommandeAchat').unavailableReason,
    /lignes sélectionnées/
  )
  assert.equal(choices.find((entry) => entry.target === 'LivraisonAchat').available, true)
  assert.equal(canTransferPurchaseTarget(entries[2]), false)
  assert.equal(
    canTransferPurchaseTarget(
      purchaseTransferTargets([{ ...sample[0], supported: true, executionMode: 'Unavailable' }])[0]
    ),
    false
  )
})

test('legacy target responses retain the previously supported operations', async () => {
  const { purchaseTransferTargets, canTransferPurchaseToExisting, canTransferPurchaseTarget } =
    await utility
  const entries = purchaseTransferTargets(sample)
  assert.equal(canTransferPurchaseTarget(entries[0], true), true)
  assert.equal(canTransferPurchaseToExisting('DocumentTypeAchatCommande', entries[0]), true)
  assert.equal(canTransferPurchaseToExisting('DocumentTypeAchatCommande', entries[1]), false)
})

test('submission guards block forbidden modes and route enabled existing receipts by their target type', async () => {
  const noLines = await transferContext({
    hasLines: true,
    lignes: [1],
    selected: {
      target: 'CommandeAchat',
      value: 'DocumentTypeAchatCommandeConf',
      available: true,
      supportsSelectedLines: false
    }
  })
  await noLines.context.transfer()
  assert.equal(noLines.calls.length, 0)
  const noExisting = await transferContext({
    mode: 'existing',
    selected: {
      target: 'CommandeAchat',
      value: 'DocumentTypeAchatCommandeConf',
      available: true,
      supportsExistingDestination: false
    }
  })
  await noExisting.context.transfer()
  assert.equal(noExisting.calls.length, 0)
  const existingReceipt = await transferContext({
    mode: 'existing',
    currentDocumentType: 'DocumentTypeAchatCommandeConf',
    selected: {
      target: 'LivraisonAchat',
      value: 'DocumentTypeAchatLivraison',
      available: true,
      supportsExistingDestination: true
    }
  })
  await existingReceipt.context.transfer()
  assert.equal(existingReceipt.calls[0].name, 'transformIntoExisting')
  assert.equal(existingReceipt.calls[0].args[2], 'LivraisonAchat')
  assert.equal(existingReceipt.calls[0].args[3], 'DocumentTypeAchatLivraison')
})
