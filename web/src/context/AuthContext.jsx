import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContext.js'
import { apiRequest } from '../lib/api.js'

const TOKEN_KEY = 'blockworld_token'

function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(getStoredToken)
  const [user, setUser] = useState(null)
  const [moderation, setModeration] = useState(null)
  const [loading, setLoading] = useState(Boolean(getStoredToken()))

  const clearSession = useCallback(() => {
    try {
      window.localStorage.removeItem(TOKEN_KEY)
    } catch {
      // Storage may be unavailable in private or restricted browsing contexts.
    }
    setToken(null)
    setUser(null)
    setModeration(null)
    setLoading(false)
  }, [])

  const markAccountModerated = useCallback((details) => {
    try {
      window.localStorage.removeItem(TOKEN_KEY)
    } catch {
      // The in-memory session is still cleared if storage is unavailable.
    }
    setToken(null)
    setUser(null)
    setModeration(details)
    setLoading(false)
  }, [])

  const saveSession = useCallback((session) => {
    try {
      window.localStorage.setItem(TOKEN_KEY, session.token)
    } catch {
      // Keep the session in memory if persistent storage is unavailable.
    }
    setToken(session.token)
    setUser(session.user)
    setModeration(null)
  }, [])

  useEffect(() => {
    if (!token) return
    let cancelled = false
    apiRequest('/auth/me', { token })
      .then(({ user: currentUser }) => {
        if (!cancelled) setUser(currentUser)
      }).catch((error) => {
        if (cancelled) return
        if (error.code === 'ACCOUNT_BANNED') markAccountModerated(error.moderation)
        else clearSession()
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [token, clearSession, markAccountModerated])

  const login = useCallback(async (credentials) => {
    const session = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
    saveSession(session)
    return session.user
  }, [saveSession])

  const register = useCallback(async (credentials) => {
    const session = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
    saveSession(session)
    return session.user
  }, [saveSession])

  const value = useMemo(() => ({
    token,
    user,
    moderation,
    loading,
    login,
    register,
    logout: clearSession,
    markAccountModerated,
    setUser,
  }), [token, user, moderation, loading, login, register, clearSession, markAccountModerated])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
