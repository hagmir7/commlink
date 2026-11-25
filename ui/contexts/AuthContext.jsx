/* eslint react/prop-types: off -- React 19 no longer supports runtime propTypes. */
/* eslint react-refresh/only-export-components: off -- Auth context exports its provider and hook. */
import { createContext, useContext, useEffect, useState } from 'react'
import {
  acceptApiSession,
  api,
  clearApiSession,
  getLoginCompany,
  restoreApiSession
} from '../utils/api'

const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [authLoading, setAuthLoading] = useState(true)
  const [user, setUser] = useState(null)

  useEffect(() => {
    let active = true
    restoreApiSession()
      .then((session) => {
        if (!active) return
        const raw = localStorage.getItem('user')
        setUser(
          session?.user || (!raw || raw === 'undefined' || raw === 'null' ? null : JSON.parse(raw))
        )
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const login = async (userData) => {
    setLoading(true)
    setMessage('')
    try {
      const company = getLoginCompany()
      const response = await api.post('auth/login', userData)
      const { token, user } = response.data
      const authData = {
        roles: (user.roles ?? []).map((role) => role.name),
        permissions: (user.permissions ?? []).map((permission) => permission.name)
      }
      // Accept the new response directly. Re-reading the old Electron session
      // here would restore the previous company's user before native login updates it.
      const session = acceptApiSession({ token, user, company, roles: authData })
      setUser(session.user)
      if (window.api) await window.api.login(session)
      return { success: true, user: session.user, roles: authData }
    } catch (error) {
      const msg =
        error?.response?.data?.message ||
        (error?.code === 'MISSING_COMPANY' ? error.message : null) ||
        'Impossible de se connecter au serveur. Veuillez vérifier votre connexion Internet.'
      setMessage(msg)
      return { success: false, message: msg }
    } finally {
      setLoading(false)
    }
  }

  const logout = async () => {
    clearApiSession()
    setUser(null)
    if (window.api) await window.api.logout()
  }

  const roles = (role) => {
    try {
      const rolesData = JSON.parse(localStorage.getItem('roles')) || {}
      const savedRoles = Array.isArray(rolesData.roles) ? rolesData.roles : []
      const required = Array.isArray(role) ? role : [role]
      return required.some((r) => savedRoles.includes(r))
    } catch {
      return false
    }
  }

  const permissions = (permission) => {
    try {
      const rolesData = JSON.parse(localStorage.getItem('roles'))
      return !!rolesData?.permissions?.includes(permission)
    } catch {
      return false
    }
  }

  return (
    <AuthContext.Provider
      value={{ login, loading, message, user, authLoading, roles, permissions, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
