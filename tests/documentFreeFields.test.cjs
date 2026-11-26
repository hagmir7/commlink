const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')

const helpers = require('esbuild')
  .build({
    entryPoints: [path.join(__dirname, '../ui/utils/documentFreeFields.js')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false
  })
  .then(({ outputFiles }) => {
    const loaded = { exports: {} }
    new Function('module', 'exports', outputFiles[0].text)(loaded, loaded.exports)
    return loaded.exports
  })

test('sales and all purchase document stages use typed, encoded custom-field URLs', async () => {
  const { documentFreeFieldsUrl } = await helpers
  const types = [
    'DocumentTypeVenteDevis',
    'DocumentTypeVenteFacture',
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
  for (const type of types) {
    assert.equal(
      documentFreeFieldsUrl(type, 'PIECE/1 ?'),
      `/documents/${type}/PIECE%2F1%20%3F/info-libre`
    )
  }
  assert.throws(() => documentFreeFieldsUrl('unknown', 'FA1'))
  assert.throws(() => documentFreeFieldsUrl(types[0], undefined))
})

test('table options come from metadata, including empty, numeric zero, and retained values', async () => {
  const { freeFieldOptions } = await helpers
  assert.deepEqual(freeFieldOptions({ name: 'Livraison', options: ['A', 'B'] }, 'A'), [
    { value: 'A', label: 'A' },
    { value: 'B', label: 'B' }
  ])
  assert.deepEqual(freeFieldOptions({ name: 'Livraison', options: [] }, null), [])
  assert.deepEqual(freeFieldOptions({ options: ['A'] }, 'Old'), [
    { value: 'A', label: 'A' },
    { value: 'Old', label: 'Old', disabled: true }
  ])
  assert.deepEqual(freeFieldOptions({ options: [{ value: 0, label: 'Aucun' }] }, 0), [
    { value: 0, label: 'Aucun' }
  ])
  assert.deepEqual(freeFieldOptions({ options: [{ code: 1, intitule: 'Choix' }] }, null), [
    { value: 1, label: 'Choix' }
  ])
})

test('PATCH includes only edited writable metadata fields and retains zero and clears', async () => {
  const { documentFreeFieldChanges } = await helpers
  const fields = [
    { name: 'Amount', type: 'amount', value: 50 },
    { name: 'Text', type: 'text', value: 'Old' },
    { name: 'Date', type: 'date', value: '2026-11-26T00:00:00' },
    { name: 'Calculated', type: 'number', isCalculable: true, value: 7 },
    { name: 'Unknown', type: 'unknown', value: 'Old' },
    { name: 'Unchanged', type: 'number', value: null }
  ]
  assert.deepEqual(
    documentFreeFieldChanges(fields, {
      Amount: 0,
      Text: '',
      Date: null,
      Calculated: 9,
      Unknown: 'New',
      Unchanged: null,
      Injected: 'X'
    }),
    { Amount: 0, Text: '', Date: null }
  )
  assert.equal(fields[0].value, 50)
})

test('null amounts and saved calendar dates remain unchanged without edits', async () => {
  const { readDocumentFreeFields, documentFreeFieldChanges } = await helpers
  const fields = readDocumentFreeFields([
    { name: 'Amount', type: 'amount', value: null },
    { name: 'Date', type: 'date', value: '2026-11-26T00:00:00+05:00' }
  ])
  const values = Object.fromEntries(fields.map((field) => [field.name, field.value]))
  assert.deepEqual(documentFreeFieldChanges(fields, values), {})
  assert.equal(values.Amount, null)
  assert.equal(values.Date, '2026-11-26T00:00:00+05:00')
})

test('invalid metadata is surfaced instead of displaying a false empty form', async () => {
  const { readDocumentFreeFields } = await helpers
  for (const data of [null, {}, [null], [{}], [{ name: '' }], [{ name: 'X' }, { name: 'X' }]]) {
    assert.throws(() => readDocumentFreeFields(data))
  }
  assert.deepEqual(readDocumentFreeFields([]), [])
})

test('unknown and calculated types are read-only; blank numbers cannot silently become zero', async () => {
  const { canEditFreeField, validFreeFieldValue } = await helpers
  assert.equal(canEditFreeField({ type: 'table' }), true)
  assert.equal(canEditFreeField({ type: 'amount', isCalculable: true }), false)
  assert.equal(canEditFreeField({ type: 'unknown' }), false)
  assert.equal(validFreeFieldValue({ type: 'number' }, 0), true)
  assert.equal(validFreeFieldValue({ type: 'amount' }, -1.5), true)
  for (const value of [null, '', NaN, Infinity]) {
    assert.equal(validFreeFieldValue({ type: 'amount' }, value), false)
  }
})

test('table fields accept selections or typed text, preserving numeric option codes', async () => {
  const { validFreeFieldValue } = await helpers
  const field = { type: 'table', value: 'Legacy', options: ['Configured'] }
  assert.equal(validFreeFieldValue(field, 'Configured'), true)
  for (const value of ['Legacy', 'Typed text', '']) {
    assert.equal(validFreeFieldValue(field, value), true)
  }
  assert.equal(validFreeFieldValue(field, null), false)
  assert.equal(validFreeFieldValue(field, 0), false)
  assert.equal(validFreeFieldValue({ type: 'table', options: [''] }, ''), true)
  assert.equal(validFreeFieldValue({ type: 'table', options: [0] }, 0), true)
  assert.equal(validFreeFieldValue({ type: 'table', options: [0] }, '0'), true)
  assert.equal(validFreeFieldValue({ type: 'table', options: [] }, 'Free text'), true)
})

test('custom-field PATCH is one name/value object; reload after success or reloadRequired', async () => {
  const fs = require('node:fs')
  const vm = require('node:vm')
  const { documentFreeFieldsUrl } = await helpers
  const source = fs.readFileSync(
    path.join(__dirname, '../ui/components/DocumentInfoList.jsx'),
    'utf8'
  )
  const start = source.indexOf('  const handleSave = async () => {')
  const end = source.indexOf('\n  return (', start)
  for (const docType of ['DocumentTypeVenteFacture', 'DocumentTypeAchatFacture']) {
    for (const scenario of ['success', 'reload-error', 'validation-error', 'resolved-failure']) {
      const calls = []
      const refreshed = []
      const committed = []
      const notices = []
      const changes = { 'Exact field name': 'Existing option', Amount: 0 }
      const context = {
        dirty: true,
        invalid: false,
        loading: false,
        saveRequest: { current: null },
        AbortController,
        docType,
        docNumber: 'FA/1',
        changes,
        documentFreeFieldsUrl,
        setSaving: () => {},
        setFields: (update) => committed.push(update),
        refresh: () => refreshed.push(true),
        errorText: (err) => err.response.data.message,
        message: { success: () => notices.push('success'), error: () => notices.push('error') },
        api: {
          patch: async (...args) => {
            calls.push(args)
            if (scenario === 'reload-error' || scenario === 'validation-error') {
              throw {
                response: {
                  data: { message: 'Rejected', reloadRequired: scenario === 'reload-error' }
                }
              }
            }
            return {
              data: scenario === 'resolved-failure' ? { success: false, reloadRequired: true } : {}
            }
          }
        }
      }
      vm.runInNewContext(source.slice(start, end) + '\nglobalThis.save = handleSave', context)
      await context.save()
      assert.equal(calls.length, 1)
      assert.equal(calls[0][0], `/documents/${docType}/FA%2F1/info-libre`)
      assert.equal(calls[0][1], changes)
      assert.equal(refreshed.length, scenario === 'validation-error' ? 0 : 1)
      assert.equal(committed.length, scenario === 'success' ? 1 : 0)
      assert.deepEqual(notices, [scenario === 'success' ? 'success' : 'error'])
      assert.equal(context.saveRequest.current, null)
      context.invalid = true
      await context.save()
      assert.equal(calls.length, 1, 'invalid batch must not submit any field')
    }
  }
})
