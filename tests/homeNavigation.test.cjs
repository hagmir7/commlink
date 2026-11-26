const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const helper = import(
  `data:text/javascript;base64,${Buffer.from(fs.readFileSync(path.join(__dirname, '../ui/utils/homeNavigation.js'), 'utf8')).toString('base64')}`
)

async function setup(pathname) {
  const { listenForHomeEscape } = await helper
  const target = new EventTarget()
  target.getComputedStyle = (element) => ({ visibility: element.visibility || 'visible' })
  const routes = []
  const overlays = []
  const cleanup = listenForHomeEscape({
    pathname,
    navigate: (route) => routes.push(route),
    target,
    root: { querySelectorAll: () => overlays }
  })
  const press = (properties = {}) => {
    const event = new Event('keydown', { cancelable: true })
    const { defaultPrevented, ...keyboardProperties } = properties
    Object.assign(event, { key: 'Escape', ...keyboardProperties })
    if (defaultPrevented) event.preventDefault()
    target.dispatchEvent(event)
    return event
  }
  return { routes, overlays, cleanup, press }
}

test('Escape returns both document lists home and removes the listener on cleanup', async () => {
  for (const pathname of ['/documents-vente', '/documents-achat']) {
    const state = await setup(pathname)
    assert.equal(state.press().defaultPrevented, true)
    assert.deepEqual(state.routes, ['/'])
    state.cleanup()
    state.press()
    assert.deepEqual(state.routes, ['/'])
  }
})

test('Escape leaves document editors, child screens and home untouched', async () => {
  for (const pathname of ['/', '/layout/create-document', '/layout/documents/FA1', '/clients']) {
    const state = await setup(pathname)
    assert.equal(state.press().defaultPrevented, false)
    assert.deepEqual(state.routes, [])
  }
})

test('visible overlays consume Escape before navigation; hidden overlays do not block it', async () => {
  const state = await setup('/documents-vente')
  state.overlays.push({ getClientRects: () => [{}] })
  state.press()
  assert.deepEqual(state.routes, [])
  state.overlays[0].visibility = 'hidden'
  state.overlays.push({ getClientRects: () => [] })
  state.press()
  assert.deepEqual(state.routes, ['/'])
  state.cleanup()
})

test('handled, repeated, modified and composing keys never navigate', async () => {
  const state = await setup('/documents-achat')
  for (const properties of [
    { key: 'Enter' },
    { defaultPrevented: true },
    { repeat: true },
    { isComposing: true },
    { altKey: true },
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true }
  ]) {
    state.press(properties)
  }
  assert.deepEqual(state.routes, [])
  state.cleanup()
})
