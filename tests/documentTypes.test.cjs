const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const constants = import(
  `data:text/javascript;base64,${Buffer.from(fs.readFileSync(path.join(__dirname, '../ui/constants/documentTypes.js'), 'utf8')).toString('base64')}`
)

test('purchase catalog uses all nine SQL DO_Type values and stays separate from sales', async () => {
  const { PURCHASE_DOCUMENT_TYPES, DOCUMENT_TYPES, DEFAULT_DOCUMENT_TYPE, ALL_DOCUMENT_TYPES } =
    await constants
  assert.deepEqual(
    PURCHASE_DOCUMENT_TYPES.map((item) => item.value),
    [10, 11, 12, 13, 14, 15, 16, 17, 18]
  )
  assert.deepEqual(
    PURCHASE_DOCUMENT_TYPES.map((item) => item.type),
    [
      'DocumentTypeAchatDemande',
      'DocumentTypeAchatCommande',
      'DocumentTypeAchatCommandeConf',
      'DocumentTypeAchatLivraison',
      'DocumentTypeAchatReprise',
      'DocumentTypeAchatAvoir',
      'DocumentTypeAchatFacture',
      'DocumentTypeAchatFactureCpta',
      'DocumentTypeAchatArchive'
    ]
  )
  assert.ok(PURCHASE_DOCUMENT_TYPES.every((item) => item.domain === 1))
  assert.ok(DOCUMENT_TYPES.every((item) => item.domain === 0))
  assert.equal(DEFAULT_DOCUMENT_TYPE.type, 'DocumentTypeVenteDevis')
  assert.equal(new Set(ALL_DOCUMENT_TYPES.map((item) => item.type)).size, ALL_DOCUMENT_TYPES.length)
})

test('list and detail queries retain the selected domain/type, including zero', async () => {
  const { ALL_DOCUMENT_TYPES, PURCHASE_DOCUMENT_TYPES } = await constants
  let source = fs.readFileSync(path.join(__dirname, '../ui/utils/documentTypeParams.js'), 'utf8')
  source = source.replace(
    /import[^\n]+\n/,
    `const ALL_DOCUMENT_TYPES = ${JSON.stringify(ALL_DOCUMENT_TYPES)}\n`
  )
  const { documentTypeParams } = await import(
    `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  )
  assert.deepEqual(documentTypeParams('DocumentTypeVenteDevis'), { doType: 0, doDomaine: 0 })
  assert.deepEqual(documentTypeParams('DocumentTypeAchatCommandeConf'), {
    doType: 12,
    doDomaine: 1
  })
  assert.deepEqual(documentTypeParams('DocumentTypeAchatFacture'), { doType: 16, doDomaine: 1 })
  for (const item of PURCHASE_DOCUMENT_TYPES) {
    assert.deepEqual(documentTypeParams(item.type), { doType: item.value, doDomaine: 1 })
  }
  assert.throws(() => documentTypeParams('unknown'))
})
