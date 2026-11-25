const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const helpers = import(
  `data:text/javascript;base64,${Buffer.from(
    fs.readFileSync(path.join(__dirname, '../ui/utils/clientSolvabilite.js'), 'utf8')
  ).toString('base64')}`
)

const choices = [
  { code: 1, intitule: 'A livrer 10000', actionLibelle: 'Livrer' },
  { code: 2, intitule: 'A surveille', actionLibelle: 'Surveiller' }
]
const settings = { codeRisqueCode: 1, codeRisque: 'A livrer 10000', codesRisque: choices }
const snapshot = { clientCode: 'CL150', codeRisqueCode: 1, risqueReel: 628158.99 }

function deferred() {
  let resolve
  let reject
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

function requests() {
  const options = deferred()
  const calculation = deferred()
  const calls = []
  const http = {
    get(url, config) {
      calls.push({ url, config })
      return url.endsWith('/options') ? options.promise : calculation.promise
    }
  }
  return { http, calls, options, calculation }
}

test('money preserves zero and never presents missing or invalid values as zero', async () => {
  const { formatSolvabiliteAmount } = await helpers
  assert.equal(formatSolvabiliteAmount(0), '0,00')
  assert.equal(formatSolvabiliteAmount('0'), '0,00')
  assert.equal(formatSolvabiliteAmount(628158.99).replace(/[\u00a0\u202f]/g, ' '), '628 158,99')
  assert.equal(formatSolvabiliteAmount(-12.5), '-12,50')
  for (const value of [null, undefined, '', ' ', NaN, Infinity, 'invalid', false]) {
    assert.equal(formatSolvabiliteAmount(value), '—')
  }
})

test('Sage dates keep the API calendar date without browser timezone shifts', async () => {
  const { formatSolvabiliteDate } = await helpers
  assert.equal(formatSolvabiliteDate('2026-09-29T00:00:00Z'), '290926')
  assert.equal(formatSolvabiliteDate('2026-11-25', '/'), '25/11/26')
  assert.equal(formatSolvabiliteDate('2026-11-25T23:30:00-10:00', '/'), '25/11/26')
  for (const date of [
    null,
    '',
    'invalid',
    '2026-02-30',
    '1753-01-01',
    '1899-12-30',
    '0001-01-01'
  ]) {
    assert.equal(formatSolvabiliteDate(date), '')
  }
})

test('risk label comes from the configured code, not action plus authorized credit', async () => {
  const { resolveSolvabiliteRisk } = await helpers
  const risk = resolveSolvabiliteRisk(null, settings)
  assert.equal(risk.ready, true)
  assert.equal(risk.code, 1)
  assert.equal(risk.options[0].label, 'A livrer 10000')
  assert.equal(risk.action, 'Livrer')
})

test('a completed response clearing risk does not inherit an old settings selection', async () => {
  const { resolveSolvabiliteRisk } = await helpers
  const risk = resolveSolvabiliteRisk({ codeRisqueCode: null, codeRisque: null }, settings)
  assert.equal(risk.code, undefined)
  assert.equal(risk.action, '')
  assert.equal(risk.ready, true)
})

test('legacy label-only responses and unconfigured selected codes stay displayable', async () => {
  const { resolveSolvabiliteRisk } = await helpers
  assert.equal(
    resolveSolvabiliteRisk(
      { codeRisque: 'A surveille', codeRisqueAction: 'RisqueTypeSurveiller' },
      settings
    ).code,
    2
  )
  const risk = resolveSolvabiliteRisk({ codeRisqueCode: 9, codeRisque: 'Ancien code' }, settings)
  assert.ok(risk.options.some((item) => item.value === 9 && item.label === 'Ancien code'))
})

test('fast settings publish before a slow calculation, with shared cancellation and encoded client', async () => {
  const { loadClientSolvabilite } = await helpers
  const mock = requests()
  const controller = new AbortController()
  const published = []
  const done = loadClientSolvabilite(mock.http, ' CL /150 ', {
    signal: controller.signal,
    onOptions: () => published.push('options'),
    onData: () => published.push('data')
  })
  assert.equal(mock.calls.length, 2)
  assert.equal(mock.calls[0].url, '/clients/CL%20%2F150/solvabilite/options')
  assert.equal(mock.calls[0].config.signal, controller.signal)
  assert.equal(mock.calls[1].config.signal, controller.signal)
  assert.equal(mock.calls[1].config.params, undefined)
  mock.options.resolve({ data: settings })
  await new Promise(setImmediate)
  assert.deepEqual(published, ['options'])
  mock.calculation.resolve({ data: snapshot })
  await done
  assert.deepEqual(published, ['options', 'data'])
})

test('manual refresh sends refresh=true and never writes client data', async () => {
  const { loadClientSolvabilite } = await helpers
  const mock = requests()
  const done = loadClientSolvabilite(mock.http, 'CL150', { refresh: true })
  assert.deepEqual(mock.calls[1].config.params, { refresh: true })
  assert.equal(mock.calls[1].config.timeout, 120000)
  mock.options.resolve({ data: settings })
  mock.calculation.resolve({ data: snapshot })
  await done
})

test('closing or switching client/company prevents late replies from publishing', async () => {
  const { loadClientSolvabilite } = await helpers
  for (const cancel of [true, false]) {
    const mock = requests()
    const controller = new AbortController()
    let current = true
    const published = []
    const done = loadClientSolvabilite(mock.http, 'CL150', {
      signal: controller.signal,
      isCurrent: () => current,
      onOptions: () => published.push('options'),
      onData: () => published.push('data'),
      onError: () => published.push('error')
    })
    if (cancel) controller.abort()
    else current = false
    mock.options.resolve({ data: settings })
    mock.calculation.resolve({ data: snapshot })
    await done
    assert.deepEqual(published, [])
  }
})

test('dropdown failure does not discard successful financial data', async () => {
  const { loadClientSolvabilite } = await helpers
  const mock = requests()
  const published = []
  const done = loadClientSolvabilite(mock.http, 'CL150', {
    onOptionsError: () => published.push('options-error'),
    onData: () => published.push('data')
  })
  mock.options.reject(new Error('Settings unavailable'))
  mock.calculation.resolve({ data: snapshot })
  await done
  assert.ok(published.includes('options-error'))
  assert.ok(published.includes('data'))
})

test('canceled requests are silent; invalid responses produce a handled error', async () => {
  const { loadClientSolvabilite } = await helpers
  const mock = requests()
  const errors = []
  const done = loadClientSolvabilite(mock.http, 'CL150', {
    onOptionsError: (error) => errors.push(error),
    onError: (error) => errors.push(error)
  })
  mock.options.reject({ code: 'ERR_CANCELED' })
  mock.calculation.resolve({ data: '<html>Unexpected proxy page</html>' })
  await done
  assert.equal(errors.length, 1)
  assert.equal(errors[0].message, 'Réponse de solvabilité invalide.')
  assert.throws(() => loadClientSolvabilite(mock.http, ' '), /Code client obligatoire/)
})
