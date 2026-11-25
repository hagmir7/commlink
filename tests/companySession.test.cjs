const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const helpers = import(
  `data:text/javascript;base64,${Buffer.from(
    fs.readFileSync(path.join(__dirname, '../ui/utils/companySession.js'), 'utf8')
  ).toString('base64')}`
)

function storage(values = {}) {
  const map = new Map(Object.entries(values))
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  }
}

test('business headers use the authenticated company, not a stale login selection', async () => {
  const { readCompany, readLoginCompany } = await helpers
  const store = storage({
    authToken: 'test-token',
    user: JSON.stringify({ company: ' STILE ' }),
    company: 'intercocina'
  })
  assert.equal(readCompany(store), 'stile')
  assert.equal(readLoginCompany(store), 'intercocina')
})

test('missing company never silently falls back to intercocina or another tenant', async () => {
  const { readCompany, normalizeCompany } = await helpers
  for (const value of [undefined, '', ' ', 'null', 'undefined']) {
    assert.equal(readCompany(storage(value == null ? {} : { company: value })), '')
  }
  assert.equal(readCompany(storage({ company: ' SERIEMOBLE ' })), 'seriemoble')
  assert.equal(normalizeCompany('Tenant-Custom'), 'tenant-custom')
})

test('restored legacy access_token session repairs company, token and roles before requests', async () => {
  const { createCompanySessionManager, readCompany } = await helpers
  const store = storage({ company: 'intercocina' })
  let calls = 0
  let notifications = 0
  const manager = createCompanySessionManager({
    storage: store,
    getSession: async () => {
      calls++
      return {
        access_token: 'restored-test-token',
        user: { company: 'stile' },
        roles: { roles: ['reader'], permissions: [] }
      }
    },
    notify: () => notifications++
  })
  await Promise.all([manager.restore(), manager.restore(), manager.restore()])
  assert.equal(calls, 1)
  assert.equal(notifications, 1)
  assert.equal(readCompany(store), 'stile')
  assert.equal(store.getItem('authToken'), 'restored-test-token')
  assert.deepEqual(JSON.parse(store.getItem('roles')), { roles: ['reader'], permissions: [] })
})

test('a late restored old session cannot overwrite a successful new-company login', async () => {
  const { createCompanySessionManager, readCompany } = await helpers
  const store = storage({ company: 'intercocina' })
  let finish
  const manager = createCompanySessionManager({
    storage: store,
    getSession: () => new Promise((resolve) => (finish = resolve))
  })
  const old = manager.restore()
  await Promise.resolve()
  manager.accept({ token: 'new-test-token', user: { company: 'intercocina' } })
  finish({ token: 'old-test-token', user: { company: 'stile' } })
  await old
  assert.equal(readCompany(store), 'intercocina')
  assert.equal(store.getItem('authToken'), 'new-test-token')
})

test('logout cannot be undone by an in-flight native session read', async () => {
  const { createCompanySessionManager } = await helpers
  const store = storage({ authToken: 'test-token', company: 'stile' })
  let finish
  const manager = createCompanySessionManager({
    storage: store,
    getSession: () => new Promise((resolve) => (finish = resolve))
  })
  const old = manager.restore()
  await Promise.resolve()
  manager.clear()
  finish({ token: 'old-test-token', user: { company: 'stile' } })
  await old
  assert.equal(store.getItem('authToken'), null)
  assert.equal(store.getItem('user'), null)
  assert.equal(store.getItem('company'), 'stile')
})

test('legacy sessions without user.company retain an explicitly recorded login company', async () => {
  const { persistCompanySession, readCompany } = await helpers
  const store = storage()
  persistCompanySession(store, { token: 'test-token', user: {}, company: 'stile' })
  assert.equal(readCompany(store), 'stile')
})

test('conflicting session companies are rejected without storing a token', async () => {
  const { persistCompanySession } = await helpers
  const store = storage({ company: 'stile' })
  assert.throws(
    () =>
      persistCompanySession(store, {
        token: 'test-token',
        user: { company: 'intercocina' },
        company: 'stile'
      }),
    /société/
  )
  assert.equal(store.getItem('authToken'), null)
})

test('unavailable Electron bridge keeps a valid browser login context', async () => {
  const { createCompanySessionManager, readCompany } = await helpers
  const store = storage({ company: 'stile', authToken: 'browser-test-token' })
  const manager = createCompanySessionManager({
    storage: store,
    getSession: async () => {
      throw new Error('IPC unavailable')
    }
  })
  await manager.restore()
  assert.equal(readCompany(store), 'stile')
  assert.equal(store.getItem('authToken'), 'browser-test-token')
})

let moduleId = 0
async function withApiContext(values, nativeSession, run) {
  const previous = {
    window: globalThis.window,
    localStorage: globalThis.localStorage,
    driver: globalThis.__companyApiDriver
  }
  const store = storage(values)
  const driver = { notifications: [], nativeCalls: 0 }
  globalThis.localStorage = store
  globalThis.window = {
    localStorage: store,
    api: {
      getSession: () => {
        driver.nativeCalls++
        return nativeSession()
      }
    },
    dispatchEvent: (event) => driver.notifications.push(event.type)
  }
  globalThis.__companyApiDriver = driver
  const moduleUrl = (source) =>
    `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  const companySource = fs.readFileSync(
    path.join(__dirname, '../ui/utils/companySession.js'),
    'utf8'
  )
  const axiosSource = `export default {create(config){
    const driver=globalThis.__companyApiDriver; driver.config=config;
    return {interceptors:{request:{use(handler){driver.handler=handler}}}}
  }}`
  const source = fs
    .readFileSync(path.join(__dirname, '../ui/utils/api.jsx'), 'utf8')
    .replace("from 'axios'", `from '${moduleUrl(axiosSource)}'`)
    .replace("from './companySession'", `from '${moduleUrl(companySource)}'`)
  try {
    const apiModule = await import(`${moduleUrl(source)}#company-context-${moduleId++}`)
    await run(apiModule, driver, store)
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      const name = key === 'driver' ? '__companyApiDriver' : key
      if (value === undefined) delete globalThis[name]
      else globalThis[name] = value
    }
  }
}

test('real Axios interceptor waits for Electron hydration before setting X-Company', async () => {
  let finish
  await withApiContext(
    { company: 'intercocina' },
    () => new Promise((resolve) => (finish = resolve)),
    async (apiModule, driver, store) => {
      const request = driver.handler({ url: '/clients/CL150/solvabilite', headers: {} })
      await Promise.resolve()
      assert.equal(driver.nativeCalls, 1)
      finish({ access_token: 'test-session-token', user: { company: 'stile' } })
      const config = await request
      assert.equal(config.headers['X-Company'], 'stile')
      assert.equal(config.headers.Authorization, 'Bearer test-session-token')
      assert.equal(store.getItem('company'), 'stile')
      assert.equal(apiModule.getCompany(), 'stile')
      assert.ok(driver.notifications.includes('company-changed'))
    }
  )
})

test('real Axios login uses the new picker value without restoring the old company first', async () => {
  await withApiContext(
    {
      company: 'intercocina',
      authToken: 'old-test-token',
      user: JSON.stringify({ company: 'stile' })
    },
    async () => {
      throw new Error('Login must not hydrate the previous session')
    },
    async (apiModule, driver) => {
      const config = await driver.handler({ url: 'auth/login', method: 'post', headers: {} })
      assert.equal(config.headers['X-Company'], 'intercocina')
      assert.equal(driver.nativeCalls, 0)
      apiModule.acceptApiSession({
        token: 'new-test-token',
        user: { company: 'intercocina' },
        company: 'intercocina'
      })
      assert.equal(apiModule.getCompany(), 'intercocina')
    }
  )
})

test('real Axios rejects a business request with no company instead of routing to a default', async () => {
  await withApiContext(
    {},
    async () => null,
    async (_apiModule, driver) => {
      await assert.rejects(
        driver.handler({ url: '/clients/CL150/solvabilite', headers: {} }),
        (error) => error.code === 'MISSING_COMPANY'
      )
    }
  )
})
