import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authApi } from '../services/endpoints'
import api, { readError, setUnauthorizedHandler, tokenStore } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)

  const clearSession = useCallback(() => {
    tokenStore.clear()
    setProfile(null)
  }, [])

  // Restore the session on a page refresh by re-validating the stored token.
  useEffect(() => {
    let active = true
    const restore = async () => {
      if (!tokenStore.get()) {
        setLoading(false)
        return
      }
      try {
        const { data } = await authApi.me()
        if (active) setProfile(data)
      } catch {
        if (active) clearSession()
      } finally {
        if (active) setLoading(false)
      }
    }
    restore()
    return () => {
      active = false
    }
  }, [clearSession])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setProfile(null)
      setSessionExpired(true)
    })
  }, [])

  const login = useCallback(async (identifier, password) => {
    try {
      const { data } = await authApi.login(identifier, password)
      tokenStore.set(data.access_token)
      api.defaults.headers.common.Authorization = `Bearer ${data.access_token}`
      const { data: me } = await authApi.me()
      setProfile(me)
      setSessionExpired(false)
      return { ok: true, role: data.user.role }
    } catch (error) {
      return { ok: false, message: readError(error, 'Unable to sign in. Please try again.') }
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // A failed audit call must never block the user from signing out.
    }
    clearSession()
  }, [clearSession])

  const refreshProfile = useCallback(async () => {
    try {
      const { data } = await authApi.me()
      setProfile(data)
    } catch {
      // Keep the previous profile if the refresh fails.
    }
  }, [])

  const value = useMemo(
    () => ({
      profile,
      user: profile?.user ?? null,
      student: profile?.student ?? null,
      faculty: profile?.faculty ?? null,
      role: profile?.user?.role ?? null,
      isAuthenticated: Boolean(profile),
      loading,
      sessionExpired,
      dismissSessionExpired: () => setSessionExpired(false),
      login,
      logout,
      refreshProfile,
    }),
    [profile, loading, sessionExpired, login, logout, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
