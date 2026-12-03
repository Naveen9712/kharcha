import { PAYMENT_METHODS, SELF_ID } from '../../constants'
import { daysInRange, eachDay, inRange } from '../date'
import { outstandingOnExpense } from './split'

export const sumAmounts = (list) => list.reduce((acc, e) => acc + e.amountPaise, 0)

export const filterByRange = (list, r) => (r ? list.filter((e) => inRange(e.date, r)) : [])

/** Only expenses on or before today count toward analytics. */
export const pastOnly = (list, today) => list.filter((e) => e.date <= today)

const withPct = (rows, total) => rows.map((r) => ({ ...r, pct: total ? (r.total / total) * 100 : 0 }))

export function byCategory(list, categoriesById) {
  const map = new Map()
  for (const e of list) {
    const row = map.get(e.categoryId) || { id: e.categoryId, total: 0, count: 0 }
    row.total += e.amountPaise
    row.count += 1
    map.set(e.categoryId, row)
  }
  const total = sumAmounts(list)
  const rows = [...map.values()].map((r) => {
    const c = categoriesById.get(r.id)
    return { ...r, name: c?.name ?? 'Uncategorised', color: c?.color ?? '#94a3b8' }
  })
  return withPct(rows, total).sort((a, b) => b.total - a.total || b.count - a.count)
}

export function bySubcategory(list, categoriesById) {
  const map = new Map()
  for (const e of list) {
    if (!e.subcategoryId) continue
    const key = `${e.categoryId}:${e.subcategoryId}`
    const row = map.get(key) || { id: key, categoryId: e.categoryId, subcategoryId: e.subcategoryId, total: 0, count: 0 }
    row.total += e.amountPaise
    row.count += 1
    map.set(key, row)
  }
  return [...map.values()]
    .map((r) => {
      const c = categoriesById.get(r.categoryId)
      const s = c?.subcategories?.find((x) => x.id === r.subcategoryId)
      return { ...r, name: s?.name ?? 'Removed', categoryName: c?.name ?? 'Uncategorised', color: c?.color ?? '#94a3b8' }
    })
    .sort((a, b) => b.total - a.total)
}

export function byPaymentMethod(list) {
  const total = sumAmounts(list)
  const rows = PAYMENT_METHODS.map((pm) => {
    const items = list.filter((e) => e.paymentMethod === pm.id)
    return { id: pm.id, name: pm.label, total: sumAmounts(items), count: items.length }
  }).filter((r) => r.count > 0)
  return withPct(rows, total).sort((a, b) => b.total - a.total || b.count - a.count)
}

/**
 * Person-wise spending: the full amount of every expense a person was part of is
 * credited to that person ("money spent with them"). Person totals therefore overlap
 * and are not meant to be summed. `share` = their split share, `owes` = unsettled share.
 */
export function byPerson(list, peopleById) {
  const map = new Map()
  for (const e of list) {
    const ids = Array.isArray(e.people) ? e.people : []
    for (const pid of ids) {
      const row = map.get(pid) || { id: pid, total: 0, count: 0, share: 0, owes: 0 }
      row.total += e.amountPaise
      row.count += 1
      if (e.splitStatus === 'split') {
        const s = e.shares?.find((x) => x.personId === pid)
        if (s) {
          row.share += s.amountPaise
          if (!s.settled) row.owes += s.amountPaise
        }
      }
      map.set(pid, row)
    }
  }
  return [...map.values()]
    .map((r) => ({ ...r, name: peopleById.get(r.id)?.name ?? 'Unknown' }))
    .sort((a, b) => b.total - a.total || b.count - a.count)
}

export const totalOutstanding = (list) => list.reduce((acc, e) => acc + outstandingOnExpense(e), 0)

/** Daily totals for every calendar day in the range (zero-filled). */
export function dailySeries(list, r) {
  const map = new Map()
  for (const e of list) {
    if (!inRange(e.date, r)) continue
    const row = map.get(e.date) || { total: 0, count: 0 }
    row.total += e.amountPaise
    row.count += 1
    map.set(e.date, row)
  }
  return eachDay(r).map((date) => ({ date, total: map.get(date)?.total ?? 0, count: map.get(date)?.count ?? 0 }))
}

/**
 * Extremes over a daily series. Highest = max total. Lowest = the smallest total among days
 * that had at least one transaction (no-spend days are reported separately).
 */
export function dayExtremes(series) {
  const active = series.filter((d) => d.count > 0)
  if (!active.length) return { highest: null, lowest: null, activeDays: 0, noSpendDays: series.length }
  const highest = active.reduce((a, b) => (b.total > a.total ? b : a))
  const lowest = active.reduce((a, b) => (b.total < a.total ? b : a))
  return { highest, lowest, activeDays: active.length, noSpendDays: series.length - active.length }
}

export function mostFrequentCategory(list, categoriesById) {
  const rows = byCategory(list, categoriesById)
  if (!rows.length) return null
  return [...rows].sort((a, b) => b.count - a.count || b.total - a.total)[0]
}

/** Spending by weekday (Mon..Sun) using JS getDay on local dates. */
export function byWeekday(list) {
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const rows = names.map((name) => ({ name, total: 0, count: 0 }))
  for (const e of list) {
    const [y, m, d] = e.date.split('-').map(Number)
    const js = new Date(y, m - 1, d).getDay() // 0 = Sun
    const idx = (js + 6) % 7
    rows[idx].total += e.amountPaise
    rows[idx].count += 1
  }
  return rows
}

/** Summary stats for a list within a range. Averages are explicit about their divisor. */
export function periodStats(list, r, today) {
  const items = filterByRange(list, r)
  const total = sumAmounts(items)
  const count = items.length
  const calendarDays = daysInRange(r)
  const elapsedEnd = r.end > today ? today : r.end
  const elapsedDays = r.start > today ? 0 : daysInRange({ start: r.start, end: elapsedEnd })
  return {
    items,
    total,
    count,
    calendarDays,
    elapsedDays,
    avgTransaction: count ? Math.round(total / count) : 0,
    avgPerCalendarDay: calendarDays ? Math.round(total / calendarDays) : 0,
    avgPerElapsedDay: elapsedDays ? Math.round(total / elapsedDays) : 0,
  }
}

export { SELF_ID }
