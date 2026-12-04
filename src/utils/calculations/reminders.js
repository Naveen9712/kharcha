import { differenceInCalendarDays, parseISO } from 'date-fns'
import { formatINR } from '../currency'
import { formatDisplayDate, todayISO } from '../date'

export const DEFAULT_REMINDERS = {
  endOfDay: { enabled: true, time: '20:00' }, // local 24h time
  debts: { enabled: true, daysBefore: 1 }, // remind this many days before the due date
  notifications: false, // phone/system notifications (needs browser permission)
}

/** Settings may predate reminders or hold partial objects — merge with defaults. */
export function reminderSettings(settings = {}) {
  const r = settings.reminders || {}
  return {
    endOfDay: { ...DEFAULT_REMINDERS.endOfDay, ...(r.endOfDay || {}) },
    debts: { ...DEFAULT_REMINDERS.debts, ...(r.debts || {}) },
    notifications: r.notifications ?? DEFAULT_REMINDERS.notifications,
  }
}

const hhmm = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

/** Due status of one uncleared debt relative to today. */
export function debtDueInfo(debt, today = todayISO()) {
  if (!debt?.dueDate || debt.status === 'cleared') return null
  const days = differenceInCalendarDays(parseISO(debt.dueDate), parseISO(today))
  const state = days < 0 ? 'overdue' : days === 0 ? 'today' : 'upcoming'
  return { days, state }
}

export function describeDue(info) {
  if (!info) return ''
  if (info.state === 'overdue') return `Overdue by ${-info.days} day${info.days === -1 ? '' : 's'}`
  if (info.state === 'today') return 'Due today'
  if (info.days === 1) return 'Due tomorrow'
  return `Due in ${info.days} days`
}

/**
 * Work out which reminders are active right now. Pure — `now` is injected so it can be tested.
 * Returns { endOfDay, debts } where each is null when there is nothing to remind about.
 * `dismissed` reminders are still returned (for notifications) but flagged.
 */
export function buildReminders({ expenses = [], debts = [], peopleById = new Map(), settings = {}, now = new Date() }) {
  const cfg = reminderSettings(settings)
  const today = todayISO(now)
  const dismissals = settings.reminderDismissals || {}
  const result = { today, endOfDay: null, debts: null }

  if (cfg.endOfDay.enabled && hhmm(now) >= cfg.endOfDay.time) {
    const loggedToday = expenses.some((e) => e.date === today)
    if (!loggedToday) {
      result.endOfDay = {
        key: 'endOfDay',
        dismissed: dismissals.endOfDay === today,
        title: "You haven't added any expenses today",
        body: 'Take a minute to record what you spent today so your reports stay accurate.',
      }
    }
  }

  if (cfg.debts.enabled) {
    const items = debts
      .map((d) => ({ debt: d, info: debtDueInfo(d, today) }))
      .filter((x) => x.info && x.info.days <= cfg.debts.daysBefore)
      .sort((a, b) => a.debt.dueDate.localeCompare(b.debt.dueDate))
      .map(({ debt, info }) => ({
        debt,
        info,
        person: peopleById.get(debt.personId)?.name ?? 'Someone',
        label: describeDue(info),
        line: `${debt.direction === 'i_owe' ? `You owe ${peopleById.get(debt.personId)?.name ?? 'someone'}` : `${peopleById.get(debt.personId)?.name ?? 'Someone'} owes you`} ${formatINR(debt.amountPaise)} — ${describeDue(info).toLowerCase()} (${formatDisplayDate(debt.dueDate, 'dd MMM')})`,
      }))
    if (items.length) {
      const overdue = items.filter((i) => i.info.state === 'overdue').length
      const dueToday = items.filter((i) => i.info.state === 'today').length
      const upcoming = items.length - overdue - dueToday
      const parts = [overdue && `${overdue} overdue`, dueToday && `${dueToday} due today`, upcoming && `${upcoming} due soon`].filter(Boolean)
      result.debts = {
        key: 'debts',
        dismissed: dismissals.debts === today,
        items,
        overdue,
        dueToday,
        upcoming,
        title: `${items.length} debt${items.length === 1 ? ' needs' : 's need'} attention`,
        summary: parts.join(' · '),
        body: items.slice(0, 3).map((i) => i.line).join('\n') + (items.length > 3 ? `\n+${items.length - 3} more` : ''),
      }
    }
  }
  return result
}

/** Which active reminders should raise a phone notification now (once per reminder per day). */
export function remindersToNotify(reminders, settings = {}) {
  const cfg = reminderSettings(settings)
  if (!cfg.notifications) return []
  const log = settings.notificationLog || {}
  return [reminders.endOfDay, reminders.debts].filter((r) => r && !r.dismissed && log[r.key] !== reminders.today)
}
