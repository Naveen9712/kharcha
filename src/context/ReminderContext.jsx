import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { showNotification } from '../services/notificationService'
import { buildReminders, remindersToNotify } from '../utils/calculations/reminders'
import { useData } from './DataContext'

const ReminderContext = createContext(null)

const NOTIFY_URL = { endOfDay: './#/add', debts: './#/debts?status=due' }

/**
 * Keeps reminders current (re-checked every minute and whenever the app comes back to the
 * foreground) and raises at most one phone notification per reminder per day.
 */
export function ReminderProvider({ children }) {
  const { expenses, debts, peopleById, settings, actions } = useData()
  const [now, setNow] = useState(() => new Date())
  const sending = useRef(false)

  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = setInterval(tick, 60_000)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const reminders = useMemo(() => buildReminders({ expenses, debts, peopleById, settings, now }), [expenses, debts, peopleById, settings, now])

  // Phone notifications (only when turned on and the browser granted permission).
  useEffect(() => {
    const due = remindersToNotify(reminders, settings)
    if (!due.length || sending.current) return
    sending.current = true
    ;(async () => {
      const log = { ...(settings.notificationLog || {}) }
      let sent = false
      for (const r of due) {
        const ok = await showNotification(r.key === 'debts' ? `${r.title} · ${r.summary}` : r.title, { body: r.body, tag: `kharcha-${r.key}`, url: NOTIFY_URL[r.key] })
        if (ok) {
          log[r.key] = reminders.today
          sent = true
        }
      }
      if (sent) await actions.updateSettings({ notificationLog: log }).catch(() => {})
      sending.current = false
    })()
  }, [reminders, settings, actions])

  const dismiss = useCallback(
    (key) => actions.updateSettings({ reminderDismissals: { ...(settings.reminderDismissals || {}), [key]: reminders.today } }),
    [actions, settings.reminderDismissals, reminders.today],
  )

  const value = useMemo(() => ({ reminders, dismiss }), [reminders, dismiss])
  return <ReminderContext.Provider value={value}>{children}</ReminderContext.Provider>
}

export const useReminders = () => useContext(ReminderContext)
