const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

test('history details renders its loading state before totals are available', async () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const Module = require('node:module')
  const source = fs.readFileSync(
    path.join(__dirname, '../ui/components/DocumentHistory.jsx'),
    'utf8'
  )
  const compiled = await require('esbuild').build({
    stdin: {
      contents: source + '\nexport { HistoryDetails }',
      resolveDir: path.join(__dirname, '../ui/components'),
      loader: 'jsx'
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    packages: 'external',
    plugins: [
      {
        name: 'isolate-render',
        setup(build) {
          build.onResolve(
            { filter: /(?:DesktopWindow|utils\/api|api\/documentHistory)$/ },
            (args) => ({ path: args.path, namespace: 'mock' })
          )
          build.onLoad({ filter: /.*/, namespace: 'mock' }, (args) => ({
            contents: args.path.includes('DesktopWindow')
              ? 'export default function Window({children}) { return children }'
              : args.path.includes('utils/api')
                ? 'export const getCompany=()=>"test"; export const restoreApiSession=async()=>{}'
                : 'export const getDocumentHistory=async()=>{}; export const getHistoryDocument=async()=>{}'
          }))
        }
      }
    ]
  })
  const renderedModule = new Module(__filename, module)
  renderedModule.paths = module.paths
  renderedModule._compile(compiled.outputFiles[0].text, __filename)
  const markup = renderToStaticMarkup(
    React.createElement(renderedModule.exports.HistoryDetails, {
      node: { id: 'test', piece: 'TEST', code: 'DE' },
      company: 'test',
      onClose: () => {}
    })
  )
  assert.match(markup, /ant-spin/)
  assert.doesNotMatch(markup, /Total HT/)
})
const helpers = import(
  `data:text/javascript;base64,${Buffer.from(fs.readFileSync(path.join(__dirname, '../ui/utils/documentHistory.js'), 'utf8')).toString('base64')}`
)
const node = (id, stage, extra = {}) => ({
  id,
  stage,
  company: 'test',
  domaine: 0,
  doType: stage,
  piece: id,
  date: '2026-01-02T00:00:00',
  ...extra
})

test('merged branches retain every node/link and use stage, not doType, for columns', async () => {
  const { layoutHistory, readHistory } = await helpers
  const nodes = [
    node('DE1', 0, { exists: false }),
    node('BC1', 1),
    node('BC2', 1),
    node('FA1', 4, { doType: 7, isCurrent: true })
  ]
  const links = [
    { source: 'DE1', target: 'BC1' },
    { source: 'BC1', target: 'FA1' },
    { source: 'BC2', target: 'FA1' }
  ]
  const graph = readHistory({ company: 'test', nodes, links }, 'test')
  const result = layoutHistory(graph.nodes, graph.links)
  assert.equal(result.nodes.length, 4)
  assert.equal(result.links.length, 3)
  assert.equal(
    result.nodes.find((n) => n.id === 'BC1').x,
    result.nodes.find((n) => n.id === 'BC2').x
  )
  assert.equal(result.nodes.find((n) => n.isCurrent).x, 424)
  assert.equal(result.nodes.find((n) => !n.exists).id, 'DE1')
  const sameColumn = result.nodes.filter((n) => n.stage === 1)
  assert.ok(Math.abs(sameColumn[0].y - sameColumn[1].y) >= 150)
})

test('rejects mismatched companies and incomplete graphs rather than showing partial history', async () => {
  const { readHistory } = await helpers
  assert.throws(() => readHistory({ company: 'other', nodes: [], links: [] }, 'test'))
  assert.throws(() =>
    readHistory(
      { company: 'test', nodes: [node('A', 0)], links: [{ source: 'A', target: 'missing' }] },
      'test'
    )
  )
  assert.throws(() =>
    readHistory({ company: 'test', nodes: [node('A', 0), node('A', 1)], links: [] }, 'test')
  )
})

test('uses detailUrl for archived headers and rejects cross-origin or mismatched detail links', async () => {
  const { historyDetailUrl } = await helpers
  const archived = node('DE1', 0, {
    exists: false,
    detailUrl: '/documents/DE1?doType=0&doDomaine=0'
  })
  assert.equal(historyDetailUrl(archived), archived.detailUrl)
  for (const detailUrl of [
    'https://evil.example/documents/DE1?doType=0&doDomaine=0',
    '//evil.example/documents/DE1?doType=0&doDomaine=0',
    '/documents/DE1?doType=3&doDomaine=0',
    '/documents/OTHER?doType=0&doDomaine=0',
    '/documents/DE1?doType=0&doDomaine=1'
  ])
    assert.throws(() => historyDetailUrl({ ...archived, detailUrl }))
})

test('dates do not shift across timezones and unknown trace amounts remain distinct from zero', async () => {
  const { historyDate, historyAmount, historyError } = await helpers
  assert.equal(historyDate('2026-01-02T00:00:00+14:00'), '02/01/26')
  assert.equal(historyAmount(null), '—')
  assert.equal(historyAmount(0), '0,00')
  assert.match(historyError({ response: { status: 422 } }), /partiel/)
})

test('GET requests preserve detail queries, request cancellation and company isolation', async (t) => {
  const { historyDetailUrl, readHistory } = await helpers
  const calls = []
  let company = 'test'
  let response = { company: 'test', nodes: [], links: [] }
  globalThis.historyTest = {
    api: {
      get: async (url, options) => {
        calls.push({ url, options })
        return { data: response }
      }
    },
    getCompany: () => company,
    historyDetailUrl,
    readHistory
  }
  t.after(() => {
    delete globalThis.historyTest
  })
  const source = fs
    .readFileSync(path.join(__dirname, '../ui/api/documentHistory.js'), 'utf8')
    .replace(/import[^\n]+\n/g, '')
  const module = await import(
    `data:text/javascript;base64,${Buffer.from('const {api,getCompany,historyDetailUrl,readHistory} = globalThis.historyTest;\n' + source).toString('base64')}`
  )
  const controller = new AbortController()
  await module.getDocumentHistory('DocumentTypeVenteDevis', 'DE/1', 'test', controller.signal)
  assert.equal(calls[0].url, '/documents/DocumentTypeVenteDevis/DE%2F1/historique')
  assert.equal(calls[0].options.signal, controller.signal)
  const archived = node('DE1', 0, { detailUrl: '/documents/DE1?doType=0&doDomaine=0' })
  response = { piece: 'DE1', doType: 0, lignes: [{ numeroTrace: 1 }, { numeroTrace: 2 }] }
  const details = await module.getHistoryDocument(archived, 'test', controller.signal)
  assert.equal(details.lignes.length, 2)
  assert.equal(calls[1].url, archived.detailUrl)
  company = 'other'
  await assert.rejects(module.getHistoryDocument(archived, 'test', controller.signal))
  assert.equal(calls.length, 2)
})
