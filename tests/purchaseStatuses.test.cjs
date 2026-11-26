const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const statuses = import(
  `data:text/javascript;base64,${Buffer.from(fs.readFileSync(path.join(__dirname, '../ui/constants/purchaseStatuses.js'), 'utf8')).toString('base64')}`
)

test('purchase DO_Type / DO_Statut labels match each document stage', async () => {
  const { getPurchaseStatusOptions } = await statuses
  const lastLabels = [
    'Accepté',
    'Accepté',
    'Envoyé',
    'Réceptionné',
    'Facturé',
    'Facturé',
    'À comptabiliser'
  ]
  lastLabels.forEach((label, index) => {
    assert.deepEqual(getPurchaseStatusOptions(10 + index), [
      { value: 0, label: 'Saisi' },
      { value: 1, label: 'Confirmé' },
      { value: 2, label }
    ])
  })
  assert.deepEqual(getPurchaseStatusOptions(17), [{ value: 2, label: 'Comptabilisée' }])
})

test('API enum names and metadata are preserved while labels and numeric codes are normalized', async () => {
  const { getPurchaseStatusOptions } = await statuses
  const options = [
    { value: '2', name: 'StoredEnum', label: 'Old label', disabled: false },
    { value: 0, label: 'Saisi' }
  ]
  const result = getPurchaseStatusOptions('13', options)
  assert.deepEqual(result[2], {
    value: 2,
    name: 'StoredEnum',
    label: 'Réceptionné',
    disabled: false
  })
  assert.equal(options[0].label, 'Old label')
  assert.deepEqual(getPurchaseStatusOptions(17, options), [
    { value: 2, name: 'StoredEnum', label: 'Comptabilisée', disabled: false }
  ])
})

test('archived and unknown document types keep API options without invented statuses', async () => {
  const { getPurchaseStatusOptions } = await statuses
  const options = [{ value: 9, label: 'API archive status' }]
  assert.deepEqual(getPurchaseStatusOptions(18), [])
  assert.deepEqual(getPurchaseStatusOptions(18, options), options)
  assert.deepEqual(getPurchaseStatusOptions(999), [])
})

test('shared list/title lookup resolves purchases and keeps sales labels unchanged', async () => {
  const { outputFiles } = await require('esbuild').build({
    entryPoints: [path.join(__dirname, '../ui/utils/helpers.js')],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    write: false
  })
  const loaded = { exports: {} }
  new Function('module', 'exports', outputFiles[0].text)(loaded, loaded.exports)
  const { getStatut, getAvailableStatuts } = loaded.exports
  assert.equal(getStatut(10, 2).label, 'Accepté')
  assert.equal(getStatut('13', '2').label, 'Réceptionné')
  assert.equal(getStatut(16, 2).label, 'À comptabiliser')
  assert.equal(getStatut(17, 2).label, 'Comptabilisée')
  assert.equal(getStatut(17, 0), null)
  assert.equal(getAvailableStatuts(17)[0].value, 2)
  assert.equal(getStatut(0, 1).label, 'Envoyé')
  assert.equal(getStatut(1, 2).label, 'A préparer')
})
