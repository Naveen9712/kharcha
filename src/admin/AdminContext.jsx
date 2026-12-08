import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getServices } from '../services'
import { ADMIN_REAUTH_EVENT } from '../services/api/client'

const AdminCtx = createContext(null)

/**
 * Admin session: role + permissions from the API, and the "confirmed with password" state.
 * The server is the authority (every /admin call checks role + confirmation); this only
 * mirrors it so the panel can show the lock screen at the right moment.
 */
export function AdminProvider({ children }) {
  const { admin } = getServices()
  const [info, setInfo] = useState(null)
  const [error, setError] = useState(null)
  const [locked, setLocked] = useState(false)
  const lastSeen = useRef(0)

  const touch = useCallback(() => {
    lastSeen.current = Date.now()
  }, [])

  const load = useCallback(async () => {
    setError(null)
    try {
      const i = await admin.session()
      setInfo(i)
      setLocked(!i.elevated)
      if (i.elevated) lastSeen.current = Date.now() - (i.sessionMinutes * 60 - i.expiresInSeconds) * 1000
    } catch (err) {
      setError(err)
    }
  }, [admin])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const onReauth = () => setLocked(true)
    window.addEventListener(ADMIN_REAUTH_EVENT, onReauth)
    return () => window.removeEventListener(ADMIN_REAUTH_EVENT, onReauth)
  }, [])

  // Lock on the client too once the idle window has passed (the server would refuse anyway).
  useEffect(() => {
    if (!info || locked) return
    const t = setInterval(() => {
      if (Date.now() - lastSeen.current > info.sessionMinutes * 60 * 1000) setLocked(true)
    }, 15000)
    return () => clearInterval(t)
  }, [info, locked])

  const elevate = useCallback(
    async (password) => {
      const i = await admin.elevate(password)
      setInfo(i)
      setLocked(false)
      lastSeen.current = Date.now()
      return i
    },
    [admin],
  )

  const lock = useCallback(async () => {
    try {
      await admin.lock()
    } finally {
      setLocked(true)
    }
  }, [admin])

  const value = useMemo(() => ({ info, error, locked, load, elevate, lock, touch, can: (p) => !!info?.permissions?.[p], api: admin }), [info, error, locked, load, elevate, lock, touch, admin])
  return <AdminCtx.Provider value={value}>{children}</AdminCtx.Provider>
}

export const useAdmin = () => useContext(AdminCtx)

/** Load admin data; keeps the previous result on screen while refreshing (filters, paging). */
export function useAdminData(loader, deps) {
  const { touch } = useAdmin()
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const seq = useRef(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    const id = ++seq.current
    setState((s) => ({ ...s, loading: true, error: null }))
    loader()
      .then((data) => {
        if (id !== seq.current) return
        touch()
        setState({ data, loading: false, error: null })
      })
      .catch((error) => id === seq.current && setState((s) => ({ ...s, loading: false, error })))
  }, deps)
  useEffect(() => {
    run()
  }, [run])
  return { ...state, reload: run, setData: (fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })) }
}
