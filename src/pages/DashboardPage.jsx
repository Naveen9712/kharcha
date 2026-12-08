import { motion } from 'framer-motion'
import { ArrowRight, BarChart3, CalendarDays, CalendarRange, CreditCard, Hash, Lightbulb, PieChart, Plus, Receipt, Sparkles, TrendingUp, Trophy, Users, Wallet, CalendarCheck, Activity } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BarsChart, DonutWithLegend, PAYMENT_COLORS, TrendChart } from '../components/charts/Charts'
import { Button, Card, CardHeader, Delta, EmptyState, RankList, Segmented, StatCard } from '../components/common/ui'
import { ExpenseTable } from '../components/expenses/ExpenseTable'
import { useData } from '../context/DataContext'
import { useUI } from '../context/UIContext'
import { totalOutstanding } from '../utils/calculations/aggregate'
import { buildDashboardSummary, buildMonthlyReport, buildTrend, monthlyComparison } from '../utils/calculations/reports'
import { formatINR, formatPercent } from '../utils/currency'
import { format, formatDisplayDate } from '../utils/date'

const TREND_VIEWS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]
const TREND_SUBTITLE = { daily: 'Last 30 days', weekly: 'Last 12 weeks (Mon–Sun)', monthly: 'Last 12 months', yearly: 'All years with data' }

function Insight({ icon: Icon, label, value, sub }) {
  return (
    <div className="flex items-start gap-3 rounded-xl p-3 transition hover:bg-surface-2">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-ink-2">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="truncate text-sm font-bold text-ink">{value}</p>
        {sub && <p className="truncate text-xs text-muted">{sub}</p>}
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { analyticsExpenses: expenses, ctx, today, expenses: allExpenses } = useData()
  const { selectedMonth, openQuickAdd } = useUI()
  const navigate = useNavigate()
  const [trendView, setTrendView] = useState('daily')

  const summary = useMemo(() => buildDashboardSummary(expenses, today), [expenses, today])
  const trend = useMemo(() => buildTrend(expenses, trendView, today), [expenses, trendView, today])
  const month = useMemo(() => buildMonthlyReport(expenses, ctx, selectedMonth, today), [expenses, ctx, selectedMonth, today])
  const year = selectedMonth.getFullYear()
  const months = useMemo(() => monthlyComparison(expenses, year, today), [expenses, year, today])
  const owed = useMemo(() => totalOutstanding(expenses), [expenses])
  const recent = useMemo(() => [...allExpenses].sort((a, b) => (b.date === a.date ? b.serialNo - a.serialNo : b.date.localeCompare(a.date))).slice(0, 6), [allExpenses])
  const r = month.report
  const monthLabel = format(selectedMonth, 'MMMM yyyy')

  if (!allExpenses.length) {
    return (
      <Card className="mx-auto mt-6 max-w-2xl overflow-hidden">
        <div className="bg-gradient-to-br from-brand-soft to-transparent px-6 pt-10">
          <EmptyState
            icon={Wallet}
            title="Start tracking your spending"
            description="Add your first expense and the dashboard, charts, reports and insights will build themselves from your real data."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button icon={Plus} onClick={() => openQuickAdd()}>
                  Add first expense
                </Button>
                <Button variant="secondary" onClick={() => navigate('/settings#data')}>
                  Import a backup or try sample data
                </Button>
              </div>
            }
          />
        </div>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Summary cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6" aria-label="Spending summary">
        <StatCard index={0} label="Today" icon={Receipt} value={formatINR(summary.today.current)} delta={summary.today.pct} deltaLabel="vs yesterday" />
        <StatCard index={1} label="This week" icon={CalendarDays} value={formatINR(summary.week.current)} delta={summary.week.pct} deltaLabel="vs same days last week" />
        <StatCard index={2} label="This month" icon={CalendarRange} value={formatINR(summary.month.current)} delta={summary.month.pct} deltaLabel="vs same days last month" />
        <StatCard index={3} label="This year" icon={BarChart3} value={formatINR(summary.year.current)} delta={summary.year.pct} deltaLabel="vs same point last year" />
        <StatCard index={4} label="Transactions" icon={Hash} accent="neutral" value={summary.totalTransactions.toLocaleString('en-IN')} hint="all time (excl. future-dated)" />
        <StatCard index={5} label="Avg. daily" icon={Activity} accent="owed" value={formatINR(summary.avgDaily.current)} delta={summary.avgDaily.pct} deltaLabel={`this month, ${summary.avgDaily.elapsedDays} days`} />
      </section>

      {/* Trend + insights */}
      <section className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader icon={TrendingUp} title="Spending trend" subtitle={TREND_SUBTITLE[trendView]} action={<Segmented size="sm" ariaLabel="Trend view" value={trendView} onChange={setTrendView} options={TREND_VIEWS} />} />
          <div className="px-2 pt-4 pb-3 sm:px-4">
            <TrendChart data={trend} labelFormatter={(p) => (trendView === 'daily' ? formatDisplayDate(p.key, 'EEE, dd MMM yyyy') : trendView === 'weekly' ? `Week of ${formatDisplayDate(p.key, 'dd MMM yyyy')}` : p.label)} />
          </div>
        </Card>

        <Card>
          <CardHeader icon={Lightbulb} title="Insights" subtitle={monthLabel} action={<Link to="/analytics" className="tap-link text-xs font-semibold text-brand hover:underline">More →</Link>} />
          <div className="grid grid-cols-1 gap-0.5 p-2 sm:grid-cols-2 xl:grid-cols-1">
            {r.count ? (
              <>
                <Insight icon={Trophy} label="Highest spending category" value={r.topCategory ? `${r.topCategory.name} · ${formatINR(r.topCategory.total)}` : '—'} sub={r.topCategory ? `${r.topCategory.pct.toFixed(1)}% of the month` : undefined} />
                <Insight icon={CalendarCheck} label="Highest spending day" value={r.highest ? `${formatDisplayDate(r.highest.date, 'EEE, dd MMM')} · ${formatINR(r.highest.total)}` : '—'} sub={r.highest ? `${r.highest.count} transactions` : undefined} />
                <Insight icon={Hash} label="Most frequent category" value={r.frequentCategory ? `${r.frequentCategory.name} · ${r.frequentCategory.count} times` : '—'} />
                <Insight icon={Users} label="Spent most with" value={r.people[0] ? `${r.people[0].name} · ${formatINR(r.people[0].total)}` : 'No people tagged'} />
                <Insight icon={Receipt} label="Average transaction" value={formatINR(r.avgTransaction)} sub={`${r.count} transactions`} />
                <Insight
                  icon={TrendingUp}
                  label={month.isCurrent ? 'vs same days last month' : `vs ${month.previousLabel}`}
                  value={(() => {
                    const c = month.isCurrent ? month.toDate : month.comparison
                    if (!c || c.pct === null) return 'No previous data'
                    return `${c.diff >= 0 ? 'Up' : 'Down'} ${formatINR(Math.abs(c.diff))} (${formatPercent(c.pct)})`
                  })()}
                />
              </>
            ) : (
              <EmptyState compact icon={Sparkles} title={`No spending in ${monthLabel}`} description="Pick another month in the top bar." />
            )}
          </div>
        </Card>
      </section>

      {/* Category + payment */}
      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader icon={PieChart} title="Category-wise spending" subtitle={monthLabel} />
          <div className="p-5">{r.categories.length ? <DonutWithLegend rows={r.categories} /> : <EmptyState compact title="Nothing to show" description={`No expenses in ${monthLabel}.`} />}</div>
        </Card>
        <Card>
          <CardHeader icon={CreditCard} title="Payment methods" subtitle={monthLabel} />
          <div className="p-5">{r.payments.length ? <DonutWithLegend rows={r.payments} colorFor={(p) => PAYMENT_COLORS[p.id]} /> : <EmptyState compact title="Nothing to show" description={`No expenses in ${monthLabel}.`} />}</div>
        </Card>
      </section>

      {/* Monthly comparison */}
      <Card>
        <CardHeader
          icon={BarChart3}
          title={`Monthly comparison · ${year}`}
          subtitle="All 12 months — click a bar to open that month's report"
          action={
            <span className="text-xs text-muted">
              Year total <b className="text-ink tabular">{formatINR(months.reduce((a, m) => a + m.total, 0))}</b>
            </span>
          }
        />
        <div className="px-2 pt-4 pb-3 sm:px-4">
          <BarsChart data={months} highlightKey={format(selectedMonth, 'yyyy-MM')} labelFormatter={(p) => format(new Date(`${p.key}-01T00:00:00`), 'MMMM yyyy')} onBarClick={() => navigate('/reports/monthly')} />
        </div>
      </Card>

      {/* Top 5s */}
      <section className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader icon={Trophy} title="Top 5 categories" subtitle={monthLabel} />
          <div className="p-5">
            <RankList rows={r.categories.slice(0, 5)} renderMeta={(x) => `${x.count}×`} />
          </div>
        </Card>
        <Card>
          <CardHeader icon={Users} title="Top 5 people" subtitle={`${monthLabel} · full amount of shared expenses`} />
          <div className="p-5">
            <RankList rows={r.people.slice(0, 5)} renderMeta={(x) => `${x.count}×`} emptyText="Tag people on expenses to see this." onRowClick={(p) => navigate(`/transactions?person=${p.id}`)} />
          </div>
        </Card>
        <Card className="flex flex-col">
          <CardHeader icon={Wallet} title="Money owed to you" subtitle="Unsettled split shares, all time" />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            <div>
              <p className="text-3xl font-extrabold tracking-tight text-owed tabular">{formatINR(owed)}</p>
              <p className="mt-1 text-xs text-muted">{owed ? 'Mark shares as paid from a transaction or the People page.' : 'Everyone is settled up. 🎉'}</p>
            </div>
            <Delta pct={month.isCurrent ? month.toDate?.pct : month.comparison.pct} label={`spending ${month.isCurrent ? 'vs same days last month' : `vs ${month.previousLabel}`}`} />
            <Button variant="secondary" size="sm" icon={ArrowRight} onClick={() => navigate('/people')} className="self-start">
              Settle up
            </Button>
          </div>
        </Card>
      </section>

      {/* Recent */}
      <Card className="overflow-hidden">
        <CardHeader icon={Receipt} title="Recent transactions" action={<Link to="/transactions" className="tap-link text-xs font-semibold text-brand hover:underline">View all →</Link>} className="pb-4" />
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <ExpenseTable rows={recent} paginate={false} />
        </motion.div>
      </Card>
    </div>
  )
}
