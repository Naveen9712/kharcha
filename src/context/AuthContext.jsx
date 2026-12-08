import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { getServices } from '../services'
import { PASSWORD_CHANGE_EVENT, UNAUTHENTICATED_EVENT } from '../services/api/client'

const AuthContext = createContext(null)

/**
 * Server-side accounts. The session lives in an HttpOnly cookie set by the API;
 * the CSRF token is held in memory by the API client only.
 */
export function AuthProvider({ children }) {
  const { auth } = getServices()
  const [session, setSession] = useState(null) // { user: {name, username, createdAt}, securityQuestions }
  const [checking, setChecking] = useState(true)
  const [offline, setOffline] = useState(null)

  const refresh = useCallback(async () => {
    try {
      const me = await auth.me()
      setSession({ user: me.user, securityQuestions: me.securityQuestions })
      setOffline(null)
    } catch (err) {
      if (err?.status === 401) setSession(null)
      else setOffline(err?.message || 'Could not reach the server.')
    } finally {
      setChecking(false)
    }
  }, [auth])

  useEffect(() => {
    refresh()
  }, [refresh])

  // Any API call that comes back 401 (expired / logged out elsewhere) returns to the login screen.
  useEffect(() => {
    const onExpired = (e) => {
      setSession((prev) => {
        if (prev) toast.message(e.detail?.message || 'Your session has ended. Please log in again.')
        return null
      })
    }
    window.addEventListener(UNAUTHENTICATED_EVENT, onExpired)
    return () => window.removeEventListener(UNAUTHENTICATED_EVENT, onExpired)
  }, [])

  // An admin issued a temporary password: re-read the account so the change-password screen shows.
  useEffect(() => {
    const onMustChange = () => refresh()
    window.addEventListener(PASSWORD_CHANGE_EVENT, onMustChange)
    return () => window.removeEventListener(PASSWORD_CHANGE_EVENT, onMustChange)
  }, [refresh])

  const login = useCallback(
    async (username, password, opts) => {
      const res = await auth.login(username, password, opts)
      setSession({ user: res.user })
      refresh()
      return res
    },
    [auth, refresh],
  )

  const signup = useCallback(
    async (data) => {
      const res = await auth.signup(data)
      setSession({ user: res.user })
      refresh()
      return res
    },
    [auth, refresh],
  )

  const logout = useCallback(async () => {
    try {
      await auth.logout()
    } catch {
      /* already logged out on the server — fine */
    }
    setSession(null)
  }, [auth])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      checking,
      offline,
      login,
      signup,
      logout,
      refresh,
      auth,
      setUser: (user) => setSession((s) => (s ? { ...s, user } : s)),
    }),
    [session, checking, offline, login, signup, logout, refresh, auth],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
