/* eslint react-refresh/only-export-components: off -- Shared Axios module, not a React component. */
import axios from 'axios'
import { createCompanySessionManager, readCompany, readLoginCompany } from './companySession'

const notifyCompany = () => window.dispatchEvent(new Event('company-changed'))
const sessions = createCompanySessionManager({
  storage: localStorage,
  getSession: () => window.api?.getSession?.() ?? null,
  notify: notifyCompany
})

export const getCompany = () => readCompany(localStorage)
export const getLoginCompany = () => readLoginCompany(localStorage)
export const restoreApiSession = () => sessions.restore()
export const acceptApiSession = (session) => sessions.accept(session)
export const clearApiSession = () => sessions.clear()
export const BASE_URL = localStorage.getItem('connection_url') || 'https://localhost:7244'

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' }
})

api.interceptors.request.use(async (config) => {
  const isLogin = /(?:^|\/)auth\/login(?:[?#]|$)/.test(config.url || '')
  // A restored Electron window must recover its session before any business
  // request reads X-Company. Login instead uses the newly selected company.
  if (!isLogin) await restoreApiSession()
  const company = isLogin ? getLoginCompany() : getCompany()
  if (!company) {
    throw Object.assign(new Error('Veuillez sélectionner une société dans la connexion.'), {
      code: 'MISSING_COMPANY'
    })
  }
  const token = localStorage.getItem('authToken')
  config.headers ||= {}
  if (token) config.headers.Authorization = `Bearer ${token}`
  config.headers['X-Company'] = company
  return config
})
