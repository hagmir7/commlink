export function normalizeCompany(value) {
  if (typeof value !== 'string') return ''
  const company = value.trim().toLowerCase()
  return company === 'null' || company === 'undefined' ? '' : company
}

function readUser(storage) {
  try {
    return JSON.parse(storage.getItem('user') || 'null')
  } catch {
    return null
  }
}

export function readLoginCompany(storage) {
  return normalizeCompany(storage.getItem('company'))
}

export function readCompany(storage) {
  const user = readUser(storage)
  // Business requests belong to the signed-in user's company. The login picker
  // can already contain another company while that previous session still exists.
  if (storage.getItem('authToken')) {
    const authenticatedCompany = normalizeCompany(user?.company ?? user?.Company)
    if (authenticatedCompany) return authenticatedCompany
  }
  return readLoginCompany(storage)
}

export function persistCompanySession(storage, session) {
  if (!session?.user) return null
  const userCompany = normalizeCompany(session.user.company ?? session.user.Company)
  const sessionCompany = normalizeCompany(session.company)
  if (userCompany && sessionCompany && userCompany !== sessionCompany) {
    throw new Error('La société de la session ne correspond pas à la société sélectionnée.')
  }
  const company = userCompany || sessionCompany || readLoginCompany(storage)
  const token = session.token || session.access_token
  if (token) storage.setItem('authToken', token)
  storage.setItem('user', JSON.stringify(session.user))
  if (session.roles) storage.setItem('roles', JSON.stringify(session.roles))
  if (company) storage.setItem('company', company)
  return { ...session, company }
}

export function createCompanySessionManager({ storage, getSession, notify = () => {} }) {
  let initialized = false
  let pending = null
  let current = null
  let generation = 0
  return {
    restore() {
      if (initialized) return Promise.resolve(current)
      if (!pending) {
        const requestGeneration = generation
        pending = Promise.resolve()
          .then(getSession)
          .then((session) => {
            if (requestGeneration === generation) {
              current = persistCompanySession(storage, session)
              initialized = true
              notify()
            }
            return current
          })
          .catch(() => {
            if (requestGeneration === generation) initialized = true
            return current
          })
      }
      return pending
    },
    accept(session) {
      const accepted = persistCompanySession(storage, session)
      generation++
      initialized = true
      current = accepted
      notify()
      return current
    },
    clear() {
      generation++
      initialized = true
      current = null
      for (const key of ['authToken', 'user', 'roles']) storage.removeItem(key)
      notify()
    }
  }
}
