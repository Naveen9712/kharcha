import { describe, expect, it } from 'vitest'
import { formatINR, formatINRCompact, paiseToInput, rupeesToPaise, splitEvenly } from '../src/utils/currency'
import { previousPeriodToDate, weeksOfMonth, isValidISODate } from '../src/utils/date'
import { computeShares, outstandingOnExpense } from '../src/utils/calculations/split'
import { byPerson, dayExtremes, dailySeries, periodStats } from '../src/utils/calculations/aggregate'
import { buildMonthlyReport, buildWeeklyReport, buildYearlyReport, buildDashboardSummary } from '../src/utils/calculations/reports'
import { dueOccurrences, occurrenceDate } from '../src/utils/calculations/recurring'
import { buildInsights } from '../src/utils/calculations/insights'
import { validateExpense } from '../src/utils/validation'

const ctx = { categoriesById: new Map([['c1', { id: 'c1', name: 'Food', color: '#f00' }], ['c2', { id: 'c2', name: 'Bills', color: '#0f0' }]]), peopleById: new Map([['p1', { id: 'p1', name: 'Rahul' }], ['p2', { id: 'p2', name: 'Priya' }]]) }
const ex = (date, rupees, extra = {}) => ({ id: `${date}-${rupees}-${Math.random()}`, date, amountPaise: rupees * 100, categoryId: 'c1', paymentMethod: 'upi', people: [], splitStatus: 'not_split', shares: [], ...extra })

describe('currency', () => {
  it('parses rupees to integer paise without float errors', () => {
    expect(rupeesToPaise('0.1')).toBe(10)
    expect(rupeesToPaise('1,23,456.78')).toBe(12345678)
    expect(rupeesToPaise('19.99')).toBe(1999)
    expect(rupeesToPaise('5.5')).toBe(550)
    expect(Number.isNaN(rupeesToPaise('1.234'))).toBe(true)
    expect(Number.isNaN(rupeesToPaise('abc'))).toBe(true)
    expect(paiseToInput(1999)).toBe('19.99')
    expect(paiseToInput(500)).toBe('5')
  })
  it('formats INR with Indian grouping', () => {
    expect(formatINR(12345678)).toBe('₹1,23,456.78')
    expect(formatINRCompact(25000000)).toBe('₹2.5L')
  })
  it('splits evenly with exact remainder distribution', () => {
    expect(splitEvenly(1000, 3)).toEqual([334, 333, 333])
    expect(splitEvenly(1000, 3).reduce((a, b) => a + b)).toBe(1000)
  })
})

describe('calendar weeks', () => {
  it('uses real Mon–Sun weeks with partial weeks (Dec 2026 starts Tue)', () => {
    const w = weeksOfMonth(new Date(2026, 11, 1))
    expect(w[0]).toMatchObject({ start: '2026-12-01', end: '2026-12-06', days: 6, isPartial: true })
    expect(w[1]).toMatchObject({ start: '2026-12-07', end: '2026-12-13', days: 7 })
    expect(w.at(-1)).toMatchObject({ start: '2026-12-28', end: '2026-12-31', days: 4 })
    expect(w.reduce((a, b) => a + b.days, 0)).toBe(31)
  })
  it('handles February in a leap year and a month starting on Monday', () => {
    const feb = weeksOfMonth(new Date(2028, 1, 1)) // 2028-02-01 is a Tuesday, leap year
    expect(feb.reduce((a, b) => a + b.days, 0)).toBe(29)
    const jun = weeksOfMonth(new Date(2026, 5, 1)) // 2026-06-01 is a Monday
    expect(jun[0]).toMatchObject({ start: '2026-06-01', end: '2026-06-07', days: 7 })
  })
  it('builds to-date comparisons that clamp to month end', () => {
    const p = previousPeriodToDate('month', new Date(2026, 2, 31)) // 31 Mar
    expect(p.previous).toEqual({ start: '2026-02-01', end: '2026-02-28' })
    const w = previousPeriodToDate('week', new Date(2026, 11, 3)) // Thu
    expect(w.current).toEqual({ start: '2026-11-30', end: '2026-12-03' })
    expect(w.previous).toEqual({ start: '2026-11-23', end: '2026-11-26' })
  })
  it('validates ISO dates strictly', () => {
    expect(isValidISODate('2026-02-30')).toBe(false)
    expect(isValidISODate('2026-02-28')).toBe(true)
  })
})

describe('splits', () => {
  it('equal split sums to total', () => {
    const { shares, error } = computeShares({ totalPaise: 100000, participants: ['self', 'p1', 'p2'] })
    expect(error).toBeNull()
    expect(shares.reduce((a, s) => a + s.amountPaise, 0)).toBe(100000)
  })
  it('custom split must match total', () => {
    const r = computeShares({ totalPaise: 1000, participants: ['self', 'p1'], method: 'custom', customAmounts: { self: 400, p1: 500 } })
    expect(r.error).toMatch(/add up/)
  })
  it('outstanding counts only unsettled non-self shares', () => {
    const e = ex('2026-12-01', 900, { splitStatus: 'split', shares: [{ personId: 'self', amountPaise: 30000, settled: true }, { personId: 'p1', amountPaise: 30000, settled: false }, { personId: 'p2', amountPaise: 30000, settled: true }] })
    expect(outstandingOnExpense(e)).toBe(30000)
  })
})

describe('aggregations', () => {
  const data = [ex('2026-12-01', 100), ex('2026-12-01', 50), ex('2026-12-03', 400), ex('2026-12-10', 25, { categoryId: 'c2' })]
  it('period stats define averages explicitly', () => {
    const s = periodStats(data, { start: '2026-12-01', end: '2026-12-31' }, '2026-12-10')
    expect(s.total).toBe(57500)
    expect(s.calendarDays).toBe(31)
    expect(s.elapsedDays).toBe(10)
    expect(s.avgPerCalendarDay).toBe(Math.round(57500 / 31))
    expect(s.avgPerElapsedDay).toBe(5750)
    expect(s.avgTransaction).toBe(Math.round(57500 / 4))
  })
  it('highest/lowest day ignore no-spend days', () => {
    const e = dayExtremes(dailySeries(data, { start: '2026-12-01', end: '2026-12-10' }))
    expect(e.highest.date).toBe('2026-12-03')
    expect(e.lowest.date).toBe('2026-12-10')
    expect(e.noSpendDays).toBe(7)
  })
  it('person totals credit full amount and track owed shares', () => {
    const rows = byPerson([ex('2026-12-01', 300, { people: ['p1', 'p2'], splitStatus: 'split', shares: [{ personId: 'self', amountPaise: 10000, settled: true }, { personId: 'p1', amountPaise: 10000, settled: false }, { personId: 'p2', amountPaise: 10000, settled: true }] })], ctx.peopleById)
    expect(rows.find((r) => r.id === 'p1')).toMatchObject({ total: 30000, share: 10000, owes: 10000 })
    expect(rows.find((r) => r.id === 'p2').owes).toBe(0)
  })
})

describe('reports', () => {
  const data = [ex('2026-11-28', 1000), ex('2026-11-30', 200), ex('2026-12-01', 300), ex('2026-12-02', 500, { categoryId: 'c2' }), ex('2026-12-07', 100)]
  it('weekly report compares like-for-like with the same weekdays of the previous week', () => {
    const r = buildWeeklyReport(data, ctx, new Date(2026, 11, 1), 1, '2026-12-10')
    expect(r.selected).toMatchObject({ start: '2026-12-01', end: '2026-12-06' })
    expect(r.report.total).toBe(80000)
    expect(r.previous).toMatchObject({ start: '2026-11-24', end: '2026-11-29', total: 100000 })
  })
  it('monthly report: weeks sum to month total, averages use calendar days', () => {
    const r = buildMonthlyReport(data, ctx, new Date(2026, 10, 1), '2026-12-10')
    expect(r.report.total).toBe(120000)
    expect(r.weeks.reduce((a, w) => a + w.total, 0)).toBe(120000)
    expect(r.report.avgPerCalendarDay).toBe(4000)
  })
  it('yearly report does not count future months as least expensive', () => {
    const r = buildYearlyReport(data, ctx, new Date(2026, 0, 1), '2026-12-10')
    expect(r.months.reduce((a, m) => a + m.total, 0)).toBe(210000)
    expect(r.mostExpensiveMonth.label).toBe('Nov')
    expect(r.elapsedMonthCount).toBe(12)
    const r2 = buildYearlyReport(data, ctx, new Date(2026, 0, 1), '2026-03-15')
    expect(r2.elapsedMonthCount).toBe(3)
  })
  it('dashboard summary handles empty data', () => {
    const s = buildDashboardSummary([], '2026-12-03')
    expect(s.today.current).toBe(0)
    expect(s.month.pct).toBe(0)
  })
})

describe('recurring schedule', () => {
  it('does not drift on month-end dates', () => {
    expect(occurrenceDate('2026-01-31', 'monthly', 1)).toBe('2026-02-28')
    expect(occurrenceDate('2026-01-31', 'monthly', 2)).toBe('2026-03-31')
  })
  it('only generates due (non-future) occurrences', () => {
    const due = dueOccurrences({ startDate: '2026-11-25', frequency: 'weekly', nextIndex: 0 }, '2026-12-10')
    expect(due.map((d) => d.date)).toEqual(['2026-11-25', '2026-12-02', '2026-12-09'])
    expect(dueOccurrences({ startDate: '2026-12-25', frequency: 'daily', nextIndex: 0 }, '2026-12-10')).toEqual([])
  })
})

describe('validation & insights', () => {
  it('rejects future-dated expenses', () => {
    const { errors } = validateExpense({ ...ex('2026-12-04', 10), description: 'x', settlementStatus: 'settled' }, { categories: [{ id: 'c1' }], today: '2026-12-03' })
    expect(errors.date).toMatch(/Future/)
  })
  it('insights stay silent without data', () => {
    const r = buildInsights({ expenses: [], ctx, today: '2026-12-03' })
    expect(r.sufficient).toBe(false)
    expect(r.facts).toHaveLength(0)
    expect(r.suggestions).toHaveLength(0)
  })
})
