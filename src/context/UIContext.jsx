import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { startOfMonth } from '../utils/date'

const UIContext = createContext(null)

export function UIProvider({ children }) {
  const [quickAdd, setQuickAdd] = useState({ open: false, expense: null })
  const [detail, setDetail] = useState(null) // expense id shown in the detail modal
  const [selectedMonth, setSelectedMonth] = useState(() => startOfMonth(new Date()))
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const openQuickAdd = useCallback((expense = null) => setQuickAdd({ open: true, expense }), [])
  const closeQuickAdd = useCallback(() => setQuickAdd({ open: false, expense: null }), [])

  // Keyboard shortcut: "n" opens Quick Add (ignored while typing).
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName
      if (e.metaKey || e.ctrlKey || e.altKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.target?.isContentEditable) return
      if (e.key === 'n' || e.key === 'N') {
        if (document.querySelector('[role="dialog"]')) return
        e.preventDefault()
        openQuickAdd()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openQuickAdd])

  const value = useMemo(
    () => ({ quickAdd, openQuickAdd, closeQuickAdd, detail, openDetail: setDetail, closeDetail: () => setDetail(null), selectedMonth, setSelectedMonth: (d) => setSelectedMonth(startOfMonth(d)), sidebarOpen, setSidebarOpen }),
    [quickAdd, openQuickAdd, closeQuickAdd, detail, selectedMonth, sidebarOpen],
  )
  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

export const useUI = () => useContext(UIContext)
