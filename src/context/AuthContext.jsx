import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { getServices } from '../services'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const { auth } = getServices()
  const [session, setSession] = useState(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    auth.getSession().then((s) => {
      setSession(s)
      setChecking(false)
    })
  }, [auth])

  const login = useCallback(async (username, password, opts) => {
    const s = await auth.login(username, password, opts)
    setSession(s)
    return s
  }, [auth])

  const logout = useCallback(async () => {
    await auth.logout()
    setSession(null)
  }, [auth])

  const refresh = useCallback(async () => setSession(await auth.getSession()), [auth])

  const value = useMemo(() => ({ session, checking, login, logout, refresh }), [session, checking, login, logout, refresh])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
