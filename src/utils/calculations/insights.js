import { DISCRETIONARY_CATEGORY_NAMES } from '../../constants'
import { formatINR, percentChange } from '../currency'
import { formatDisplayDate, fromISODate, monthRange, previousPeriodToDate, subDays, toISODate, addMonths, format } from '../date'
import { byCategory, byPaymentMethod, byPerson, byWeekday, dailySeries, dayExtremes, filterByRange, sumAmounts, totalOutstanding } from './aggregate'

const MIN_TX_FOR_PATTERNS = 10

const fact = (id, title, detail, extra = {}) => ({ id, kind: 'fact', title, detail, ...extra })
const suggestion = (id, title, detail, extra = {}) => ({ id, kind: 'suggestion', title, detail, ...extra })

function monthTrend(expenses, today) {
  const t = fromISODate(today)
  const months = Array.from({ length: 6 }, (_, i) => {
    const md = addMonths(t, i - 5)
    const r = monthRange(md)
    const items = filterByRange(expenses, r)
    return { label: format(md, 'MMM yyyy'), total: sumAmounts(items), count: items.length, complete: r.end < today }
  })
  const complete = months.filter((m) => m.complete && m.count > 0)
  return { months, complete }
}

/** Category changes this month-to-date vs the same days of last month. */
export function categoryChanges(expenses, ctx, today) {
  const p = previousPeriodToDate('month', fromISODate(today))
  const cur = byCategory(filterByRange(expenses, p.current), ctx.categoriesById)
  const prev = new Map(byCategory(filterByRange(expenses, p.previous), ctx.categoriesById).map((c) => [c.id, c]))
  const ids = new Set([...cur.map((c) => c.id), ...prev.keys()])
  return {
    currentRange: p.current,
    previousRange: p.previous,
    rows: [...ids]
      .map((id) => {
        const c = cur.find((x) => x.id === id)
        const pr = prev.get(id)
        const now = c?.total ?? 0
        const before = pr?.total ?? 0
        return { id, name: c?.name ?? pr?.name, color: c?.color ?? pr?.color, current: now, previous: before, diff: now - before, pct: percentChange(now, before) }
      })
      .sort((a, b) => b.diff - a.diff),
  }
}

/**
 * Rule-based insights. Facts are computed numbers; suggestions are clearly labelled
 * recommendations, and each one only fires when its data threshold is met.
 */
export function buildInsights({ expenses, debts = [], recurring = [], ctx, today }) {
  const facts = []
  const suggestions = []
  const notes = []

  if (!expenses.length) {
    return { facts, suggestions, notes: ['Add some expenses to see insights. Nothing is estimated without data.'], sufficient: false }
  }

  const all = expenses
  const total = sumAmounts(all)
  const cats = byCategory(all, ctx.categoriesById)
  const people = byPerson(all, ctx.peopleById)
  // "Used most" = most transactions (amount breaks ties).
  const pays = [...byPaymentMethod(all)].sort((a, b) => b.count - a.count || b.total - a.total)

  facts.push(fact('top-category', 'Where most of your money goes', `${cats[0].name} — ${formatINR(cats[0].total)} (${cats[0].pct.toFixed(1)}% of all recorded spending).`, { basis: 'All recorded expenses' }))
  const freq = [...cats].sort((a, b) => b.count - a.count)[0]
  facts.push(fact('frequent-category', 'Most frequent category', `${freq.name} — ${freq.count} transaction${freq.count === 1 ? '' : 's'}.`, { basis: 'All recorded expenses' }))
  if (people.length) {
    facts.push(fact('top-person', 'Who you spend the most with', `${people[0].name} — ${formatINR(people[0].total)} across ${people[0].count} expense${people[0].count === 1 ? '' : 's'}.`, { basis: 'Full amount of expenses they were part of' }))
  } else {
    notes.push('No people are tagged on expenses yet, so person-based insights are skipped.')
  }
  facts.push(fact('top-payment', 'Most used payment method', `${pays[0].name} — ${pays[0].count} transaction${pays[0].count === 1 ? '' : 's'}, ${formatINR(pays[0].total)} (${pays[0].pct.toFixed(1)}%).`, { basis: 'All recorded expenses' }))
  facts.push(fact('avg-transaction', 'Average transaction', `${formatINR(Math.round(total / all.length))} over ${all.length} transactions.`, { basis: 'All recorded expenses' }))

  // Day-of-week pattern
  const span = { start: all.reduce((m, e) => (e.date < m ? e.date : m), all[0].date), end: today }
  const spanDays = dailySeries([], span).length
  if (all.length >= MIN_TX_FOR_PATTERNS && spanDays >= 14) {
    const wd = byWeekday(all)
    const top = [...wd].sort((a, b) => b.total - a.total)[0]
    facts.push(fact('weekday', 'Your most expensive weekday', `${top.name} — ${formatINR(top.total)} in total (${top.count} transactions).`, { basis: `${spanDays} days of history` }))
    const weekend = wd[5].total + wd[6].total
    const weekday = wd.slice(0, 5).reduce((a, b) => a + b.total, 0)
    const weekendPerDay = weekend / 2
    const weekdayPerDay = weekday / 5
    if (spanDays >= 28 && weekdayPerDay > 0 && weekendPerDay >= weekdayPerDay * 1.5) {
      suggestions.push(suggestion('weekend', 'Weekends cost noticeably more', `Per weekend day you spend about ${(weekendPerDay / weekdayPerDay).toFixed(1)}× a weekday. Planning weekend outings or setting a weekend cap could help.`, { basis: `${spanDays} days of history` }))
    }
  } else {
    notes.push('Weekday patterns need at least 10 transactions over 14+ days.')
  }

  const ex = dayExtremes(dailySeries(all, span))
  if (ex.highest) facts.push(fact('highest-day', 'Most expensive day on record', `${formatDisplayDate(ex.highest.date, 'EEE, dd MMM yyyy')} — ${formatINR(ex.highest.total)}.`, { basis: 'All recorded expenses' }))

  // Month-over-month trend
  const trend = monthTrend(all, today)
  const p = previousPeriodToDate('month', fromISODate(today))
  const curTo = sumAmounts(filterByRange(all, p.current))
  const prevTo = sumAmounts(filterByRange(all, p.previous))
  if (prevTo > 0) {
    const pct = percentChange(curTo, prevTo)
    facts.push(fact('mtd', curTo >= prevTo ? 'Spending is up this month' : 'Spending is down this month', `${formatINR(curTo)} so far vs ${formatINR(prevTo)} over the same days last month (${pct > 0 ? '+' : ''}${pct.toFixed(1)}%).`, { basis: `${formatDisplayDate(p.current.start, 'dd MMM')}–${formatDisplayDate(p.current.end, 'dd MMM')} vs ${formatDisplayDate(p.previous.start, 'dd MMM')}–${formatDisplayDate(p.previous.end, 'dd MMM')}`, trend: curTo >= prevTo ? 'up' : 'down' }))
  } else {
    notes.push('No spending recorded for the same days last month, so the month-over-month trend is not shown.')
  }
  if (trend.complete.length >= 3) {
    const last3 = trend.complete.slice(-3)
    const rising = last3[0].total < last3[1].total && last3[1].total < last3[2].total
    const falling = last3[0].total > last3[1].total && last3[1].total > last3[2].total
    if (rising || falling) {
      facts.push(fact('3m-trend', rising ? 'Three months of rising spending' : 'Three months of falling spending', last3.map((m) => `${m.label}: ${formatINR(m.total, { whole: true })}`).join(' → '), { basis: 'Last three complete months', trend: rising ? 'up' : 'down' }))
    }
  }

  // Category increases
  const cc = categoryChanges(all, ctx, today)
  const increased = cc.rows.filter((r) => r.previous > 0 && r.diff >= 50000 && r.pct >= 25)
  increased.slice(0, 3).forEach((r) =>
    suggestions.push(suggestion(`cat-up-${r.id}`, `${r.name} spending has climbed`, `${formatINR(r.current)} this month vs ${formatINR(r.previous)} over the same days last month (+${r.pct.toFixed(0)}%). Worth a look if it wasn't planned.`, { basis: 'Month-to-date vs same days last month' })),
  )

  // Frequent small purchases in the last 30 days
  const last30 = filterByRange(all, { start: toISODate(subDays(fromISODate(today), 29)), end: today })
  const small = byCategory(last30.filter((e) => e.amountPaise <= 30000), ctx.categoriesById).filter((c) => c.count >= 8 && c.total >= 100000)
  small.slice(0, 2).forEach((c) =>
    suggestions.push(suggestion(`small-${c.id}`, `Small ${c.name} purchases add up`, `${c.count} purchases of ₹300 or less in the last 30 days, totalling ${formatINR(c.total)}. Cutting a few of these is often the easiest saving.`, { basis: 'Last 30 days' })),
  )

  // Discretionary share
  if (last30.length >= MIN_TX_FOR_PATTERNS) {
    const t30 = sumAmounts(last30)
    const disc = byCategory(last30, ctx.categoriesById).filter((c) => DISCRETIONARY_CATEGORY_NAMES.includes(c.name))
    const discTotal = disc.reduce((a, b) => a + b.total, 0)
    const share = t30 ? (discTotal / t30) * 100 : 0
    facts.push(fact('discretionary', 'Discretionary share (last 30 days)', `${share.toFixed(0)}% of spending went to ${DISCRETIONARY_CATEGORY_NAMES.join(', ')} (${formatINR(discTotal)}).`, { basis: 'Last 30 days' }))
    if (share >= 45) {
      const topDisc = disc.sort((a, b) => b.total - a.total)[0]
      suggestions.push(suggestion('discretionary', 'Room to trim flexible spending', `Nearly half of recent spending is discretionary. ${topDisc ? `${topDisc.name} (${formatINR(topDisc.total)}) is the biggest — ` : ''}a monthly limit there would have the most impact.`, { basis: 'Last 30 days' }))
    }
  }

  // Money to collect / repay
  const outstanding = totalOutstanding(all)
  if (outstanding > 0) {
    const owing = people.filter((pp) => pp.owes > 0)
    suggestions.push(suggestion('collect', 'Collect pending split money', `${owing.length} ${owing.length === 1 ? 'person owes' : 'people owe'} you ${formatINR(outstanding)} from split expenses${owing[0] ? ` — most from ${owing[0].name} (${formatINR(owing[0].owes)})` : ''}.`, { basis: 'Unsettled split shares' }))
  }
  const iOwe = debts.filter((d) => d.direction === 'i_owe' && d.status === 'not_cleared')
  if (iOwe.length) {
    suggestions.push(suggestion('repay', 'Pending debts to repay', `You have ${iOwe.length} uncleared debt${iOwe.length === 1 ? '' : 's'} totalling ${formatINR(sumAmounts(iOwe))}.`, { basis: 'Debts marked Not Cleared' }))
  }

  const activeRecurring = recurring.filter((r) => r.active)
  if (activeRecurring.length) {
    const perMonth = activeRecurring.reduce((acc, r) => acc + monthlyEquivalent(r), 0)
    facts.push(fact('recurring', 'Recurring commitments', `${activeRecurring.length} active recurring expense${activeRecurring.length === 1 ? '' : 's'} ≈ ${formatINR(perMonth)} per month.`, { basis: 'Active recurring templates' }))
  }

  return { facts, suggestions, notes, sufficient: true }
}

export function monthlyEquivalent(r) {
  const factor = { daily: 30.4375, weekly: 4.348, monthly: 1, yearly: 1 / 12 }[r.frequency] ?? 1
  return Math.round(r.amountPaise * factor)
}

/** Direct answers for the Summary page questions, scoped to a range. */
export function answerQuestions(expenses, ctx, r, today) {
  const items = filterByRange(expenses, r)
  if (!items.length) return null
  const cats = byCategory(items, ctx.categoriesById)
  const people = byPerson(items, ctx.peopleById)
  const pays = [...byPaymentMethod(items)].sort((a, b) => b.count - a.count || b.total - a.total)
  const wd = byWeekday(items)
  const series = dailySeries(items, { start: r.start, end: r.end > today ? today : r.end })
  const topDays = [...series].filter((d) => d.count).sort((a, b) => b.total - a.total).slice(0, 3)
  return {
    total: sumAmounts(items),
    count: items.length,
    topCategory: cats[0],
    categories: cats,
    topPerson: people[0] ?? null,
    topPayment: pays[0],
    weekdays: wd,
    topWeekday: [...wd].sort((a, b) => b.total - a.total)[0],
    topDays,
  }
}
