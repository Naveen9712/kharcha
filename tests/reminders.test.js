import { describe, expect, it } from 'vitest'
import { buildReminders, debtDueInfo, describeDue, remindersToNotify, reminderSettings } from '../src/utils/calculations/reminders'
import { validateDebt } from '../src/utils/validation'

const at = (iso, time) => new Date(`${iso}T${time}:00`)
const people = new Map([['p1', { id: 'p1', name: 'Rahul' }]])
const debt = (dueDate, extra = {}) => ({ id: `d-${dueDate}`, personId: 'p1', direction: 'i_owe', amountPaise: 250000, date: '2026-11-20', dueDate, status: 'not_cleared', ...extra })

describe('end-of-day reminder', () => {
  it('fires only after the set time when nothing is logged today', () => {
    expect(buildReminders({ now: at('2026-12-04', '19:59') }).endOfDay).toBeNull()
    expect(buildReminders({ now: at('2026-12-04', '20:00') }).endOfDay).not.toBeNull()
    expect(buildReminders({ now: at('2026-12-04', '21:00'), expenses: [{ date: '2026-12-04' }] }).endOfDay).toBeNull()
    expect(buildReminders({ now: at('2026-12-04', '21:00'), expenses: [{ date: '2026-12-03' }] }).endOfDay).not.toBeNull()
  })
  it('respects custom time, disabling and dismiss-for-today', () => {
    const s = { reminders: { endOfDay: { enabled: true, time: '22:30' } } }
    expect(buildReminders({ now: at('2026-12-04', '22:00'), settings: s }).endOfDay).toBeNull()
    expect(buildReminders({ now: at('2026-12-04', '23:00'), settings: { reminders: { endOfDay: { enabled: false } } } }).endOfDay).toBeNull()
    const r = buildReminders({ now: at('2026-12-04', '21:00'), settings: { reminderDismissals: { endOfDay: '2026-12-04' } } })
    expect(r.endOfDay.dismissed).toBe(true)
    const next = buildReminders({ now: at('2026-12-05', '21:00'), settings: { reminderDismissals: { endOfDay: '2026-12-04' } } })
    expect(next.endOfDay.dismissed).toBe(false)
  })
})

describe('debt reminders', () => {
  it('classifies due dates', () => {
    expect(debtDueInfo(debt('2026-12-01'), '2026-12-04')).toEqual({ days: -3, state: 'overdue' })
    expect(debtDueInfo(debt('2026-12-04'), '2026-12-04').state).toBe('today')
    expect(describeDue(debtDueInfo(debt('2026-12-05'), '2026-12-04'))).toBe('Due tomorrow')
    expect(debtDueInfo(debt(null), '2026-12-04')).toBeNull()
    expect(debtDueInfo(debt('2026-12-01', { status: 'cleared' }), '2026-12-04')).toBeNull()
  })
  it('includes overdue, today and within the lead time, sorted by due date', () => {
    const debts = [debt('2026-12-10'), debt('2026-12-05'), debt('2026-11-30'), debt('2026-12-04'), debt(null)]
    const r = buildReminders({ debts, peopleById: people, now: at('2026-12-04', '09:00') })
    expect(r.debts.items.map((i) => i.debt.dueDate)).toEqual(['2026-11-30', '2026-12-04', '2026-12-05'])
    expect(r.debts).toMatchObject({ overdue: 1, dueToday: 1, upcoming: 1 })
    expect(r.debts.items[0].line).toMatch(/You owe Rahul ₹2,500.00 — overdue by 4 days/)
    const wider = buildReminders({ debts, peopleById: people, now: at('2026-12-04', '09:00'), settings: { reminders: { debts: { enabled: true, daysBefore: 7 } } } })
    expect(wider.debts.items).toHaveLength(4)
    expect(buildReminders({ debts, now: at('2026-12-04', '09:00'), settings: { reminders: { debts: { enabled: false } } } }).debts).toBeNull()
  })
})

describe('notifications', () => {
  const s = { reminders: { notifications: true } }
  it('notifies once per reminder per day and never when dismissed or turned off', () => {
    const r = buildReminders({ debts: [debt('2026-12-04')], now: at('2026-12-04', '21:00'), settings: s })
    expect(remindersToNotify(r, s).map((x) => x.key)).toEqual(['endOfDay', 'debts'])
    expect(remindersToNotify(r, { ...s, notificationLog: { endOfDay: '2026-12-04' } }).map((x) => x.key)).toEqual(['debts'])
    expect(remindersToNotify(r, {})).toEqual([])
    const dismissed = buildReminders({ now: at('2026-12-04', '21:00'), settings: { ...s, reminderDismissals: { endOfDay: '2026-12-04' } } })
    expect(remindersToNotify(dismissed, s)).toEqual([])
  })
  it('fills defaults for old settings', () => {
    expect(reminderSettings({})).toMatchObject({ endOfDay: { enabled: true, time: '20:00' }, debts: { daysBefore: 1 }, notifications: false })
  })
})

describe('debt due date validation', () => {
  const base = { personId: 'p1', amountPaise: 100, date: '2026-12-01', direction: 'i_owe', status: 'not_cleared' }
  it('allows a future due date but not one before the debt date', () => {
    expect(validateDebt({ ...base, dueDate: '2027-01-15' }, { today: '2026-12-04' }).valid).toBe(true)
    expect(validateDebt({ ...base, dueDate: '2026-11-30' }, { today: '2026-12-04' }).errors.dueDate).toMatch(/before/)
    expect(validateDebt({ ...base, dueDate: null }, { today: '2026-12-04' }).valid).toBe(true)
  })
})
