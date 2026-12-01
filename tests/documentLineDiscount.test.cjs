const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { test } = require('node:test')

const source = fs.readFileSync(path.join(__dirname, '../ui/components/DocumentLines.jsx'), 'utf8')
const match = source.match(/const buildUpdatePayload = [\s\S]*?\n\}\)/)
assert.ok(match, 'shared single-line/bulk payload builder must exist')
const buildUpdatePayload = vm.runInNewContext(`${match[0]}\nbuildUpdatePayload`)

for (const value of [0, '0', null, '']) {
  test(`line update serializes ${JSON.stringify(value)} as an explicit zero discount`, () => {
    const payload = JSON.parse(JSON.stringify(buildUpdatePayload({ remise: value }, 'TEST', 1)))
    assert.equal(payload.remiseValeur, 0)
    assert.equal(payload.articleRef, 'TEST')
    assert.equal(payload.key, 1)
  })
}

test('line updates retain positive discounts and omit absent or invalid values', () => {
  const serialize = (values) => JSON.parse(JSON.stringify(buildUpdatePayload(values, 'TEST', 1)))
  assert.equal(serialize({ remise: 12.5 }).remiseValeur, 12.5)
  assert.equal(serialize({ remise: '7' }).remiseValeur, 7)
  assert.equal(Object.hasOwn(serialize({}), 'remiseValeur'), false)
  assert.equal(Object.hasOwn(serialize({ remise: 'invalid' }), 'remiseValeur'), false)
})
