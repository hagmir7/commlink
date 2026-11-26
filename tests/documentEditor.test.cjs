const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { test } = require('node:test')
const constants = import(
  `data:text/javascript;base64,${Buffer.from(fs.readFileSync(path.join(__dirname, '../ui/constants/documentTypes.js'), 'utf8')).toString('base64')}`
)
const helpers = constants.then(async ({ ALL_DOCUMENT_TYPES }) => {
  const source = fs
    .readFileSync(path.join(__dirname, '../ui/utils/documentEditor.js'), 'utf8')
    .replace(/import[^\n]+\n/, `const ALL_DOCUMENT_TYPES = ${JSON.stringify(ALL_DOCUMENT_TYPES)}\n`)
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
})

test('all purchase stages resolve to supplier editor profiles without changing sales', async () => {
  const { documentEditorProfile } = await helpers
  const { PURCHASE_DOCUMENT_TYPES } = await constants
  for (const type of PURCHASE_DOCUMENT_TYPES) {
    const profile = documentEditorProfile(type.type)
    assert.equal(profile.isPurchase, true)
    assert.equal(profile.domain, 1)
    assert.equal(profile.value, type.value)
    assert.equal(profile.partyLabel, 'Fournisseur')
  }
  assert.equal(documentEditorProfile('DocumentTypeVenteDevis').isPurchase, false)
  assert.equal(documentEditorProfile('DocumentTypeVenteCommande').partyLabel, 'Client')
  assert.equal(documentEditorProfile('invalid'), null)
})

test('supplier account codes are not rewritten with the sales CL prefix', async () => {
  const { normalizeDocumentParty } = await helpers
  assert.equal(normalizeDocumentParty(' fo001 ', true), 'FO001')
  assert.equal(normalizeDocumentParty('123', true), '123')
  assert.equal(normalizeDocumentParty('123'), 'CL123')
  assert.equal(normalizeDocumentParty(' cl001 '), 'CL001')
})

test('purchase statuses come from the API or an unchanged stored value, never a sales default', async () => {
  const { purchaseStatusValue } = await helpers
  assert.equal(purchaseStatusValue([{ value: 0, label: 'Saisi' }], 0), 0)
  assert.equal(
    purchaseStatusValue([{ value: 2, name: 'BackendStatus', label: 'Backend' }], 2),
    'BackendStatus'
  )
  assert.equal(purchaseStatusValue([], 3, 3), 3)
  assert.throws(() => purchaseStatusValue([], 1, 3))
  assert.throws(() => purchaseStatusValue([], undefined, null))
})

test('purchase create and update preserve the route document type and encode piece numbers', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../ui/pages/create-document.jsx'), 'utf8')
  const start = source.indexOf('  const update = async')
  const end = source.indexOf('  const handleValidate = async', start)
  const { PURCHASE_DOCUMENT_TYPES } = await constants
  for (const type of PURCHASE_DOCUMENT_TYPES) {
    const calls = []
    const context = {
      documentType: type.type,
      piece: 'FO/1',
      api: {
        post: async (url, payload) => {
          calls.push({ url, payload })
          return { data: { piece: 'NEW/1' } }
        },
        patch: async (url, payload) => {
          calls.push({ url, payload })
          return { data: {} }
        }
      },
      navigate: (url, options) => calls.push({ navigate: url, options }),
      focusReference: () => {},
      message: { error: () => {} },
      console,
      getErrorMessage: (error) => error.message
    }
    vm.runInNewContext(source.slice(start, end) + '\nglobalThis.actions = {create,update}', context)
    await context.actions.create({ clientCode: 'FO001', documentType: 'DocumentTypeVenteDevis' })
    assert.equal(calls[0].payload.documentType, type.type)
    assert.equal(calls[0].payload.clientCode, 'FO001')
    assert.equal(calls[1].navigate, `/documents/NEW%2F1?documentType=${type.type}`)
    assert.equal(calls[1].options.replace, true)
    await context.actions.update({ clientCode: 'FO001' })
    assert.equal(calls[2].url, `documents/${type.type}/FO%2F1`)
    assert.equal(calls[2].payload.documentType, type.type)
  }
})
