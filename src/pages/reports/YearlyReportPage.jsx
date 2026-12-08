import { BarChart3, CalendarRange, Crown, Feather, LineChart, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BarsChart, TrendChart } from '../../components/charts/Charts'
import { ExportMenu } from '../../components/common/ExportMenu'
import { YearPicker } from '../../components/common/pickers'
import { Badge, Card, CardHeader, PageHeader, StatCard } from '../../components/common/ui'
import { Breakdowns, ComparisonPill, DayExtremes, NoData, ReportStats, ReportTransactions } from '../../components/reports/ReportParts'
import { useData } from '../../context/DataContext'
import { useUI } from '../../context/UIContext'
import { yearlyDocument } from '../../services/reportService'
import { buildYearlyReport } from '../../utils/calculations/reports'
import { formatINR } from '../../utils/currency'

export default function YearlyReportPage() {
  const { analyticsExpenses: expenses, ctx, today } = useData()
  const { setSelectedMonth } = useUI()
  const navigate = useNavigate()
  const thisYear = Number(today.slice(0, 4))
  const years = useMemo(() => {
    const s = new Set(expenses.map((e) => Number(e.date.slice(0, 4))))
    s.add(thisYear)
    return [...s].sort((a, b) => b - a)
  }, [expenses, thisYear])
  const [year, setYear] = useState(thisYear)
  const data = useMemo(() => buildYearlyReport(expenses, ctx, new Date(year, 0, 1), today), [expenses, ctx, year, today])
  const r = data.report
  const [weekly, setWeekly] = useState(false)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${year} in review`}
        description="Annual totals, month-by-month and week-by-week trends."
        actions={
          <>
            <YearPicker value={year} onChange={setYear} years={years} />
            <ExportMenu label="Download year" disabled={!r.count} getDocument={() => yearlyDocument(data, ctx)} />
          </>
        }
      />

      {data.yoy ? <ComparisonPill comparison={data.yoy} label={`${year - 1} (full year)`} /> : <p className="text-sm text-muted">No data for {year - 1}, so there is no year-over-year comparison.</p>}
      {data.yoyToDate && <ComparisonPill comparison={data.yoyToDate} label={`the same point in ${year - 1}`} />}

      {!r.count ? (
        <NoData label={String(year)} />
      ) : (
        <>
          <ReportStats
            report={r}
            comparison={data.yoyToDate ?? data.yoy ?? undefined}
            comparisonLabel={data.yoyToDate ? 'vs same point last year' : 'vs last year'}
            avgMode="elapsed"
            extra={[
              <StatCard key="avgm" index={4} label="Avg. per month" icon={CalendarRange} accent="neutral" value={formatINR(data.avgMonthly)} hint={`÷ ${data.elapsedMonthCount} month${data.elapsedMonthCount === 1 ? '' : 's'}${data.isCurrent ? ' so far' : ''}`} />,
              <StatCard key="most" index={5} label="Most expensive month" icon={Crown} accent="danger" value={data.mostExpensiveMonth?.fullLabel ?? '—'} hint={data.mostExpensiveMonth ? formatINR(data.mostExpensiveMonth.total) : ''} />,
              <StatCard key="least" index={6} label="Least expensive month" icon={Feather} accent="success" value={data.leastExpensiveMonth?.fullLabel ?? '—'} hint={data.leastExpensiveMonth ? formatINR(data.leastExpensiveMonth.total) : ''} />,
              <StatCard key="tx" index={7} label="Highest day" icon={TrendingUp} accent="owed" value={r.highest ? formatINR(r.highest.total) : '—'} hint={r.highest ? new Date(`${r.highest.date}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''} />,
            ]}
          />

          <Card>
            <CardHeader
              icon={weekly ? LineChart : BarChart3}
              title={weekly ? 'Week-by-week spending' : '12-month spending'}
              subtitle={weekly ? 'Mon–Sun weeks of the year' : 'Click a month to open its report'}
              action={
                <button type="button" onClick={() => setWeekly((w) => !w)} className="tap-link text-xs font-semibold text-brand hover:underline">
                  Show {weekly ? 'months' : 'weeks'}
                </button>
              }
            />
            <div className="px-2 pt-4 pb-3 sm:px-4">
              {weekly ? (
                <TrendChart data={data.weeks.filter((w) => w.elapsed).map((w) => ({ key: w.start, label: w.label, total: w.total, count: w.count, rangeLabel: w.rangeLabel }))} labelFormatter={(p) => `${p.label} · ${p.rangeLabel}`} />
              ) : (
                <BarsChart
                  data={data.months.map((m) => ({ key: m.key, label: m.label, total: m.total, count: m.count, fullLabel: m.fullLabel }))}
                  height={280}
                  highlightKey={data.mostExpensiveMonth?.key}
                  labelFormatter={(p) => `${p.fullLabel} ${year}`}
                  onBarClick={(p) => {
                    setSelectedMonth(new Date(`${p.key}-01T00:00:00`))
                    navigate('/reports/monthly')
                  }}
                />
              )}
            </div>
            <div className="px-5 pb-5">
              <DayExtremes report={r} />
            </div>
          </Card>

          <Card>
            <CardHeader icon={CalendarRange} title="Month by month" subtitle={`${year}`} />
            <div className="grid grid-cols-2 gap-2 p-5 sm:grid-cols-3 lg:grid-cols-6">
              {data.months.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  disabled={!m.elapsed}
                  onClick={() => {
                    setSelectedMonth(new Date(`${m.key}-01T00:00:00`))
                    navigate('/reports/monthly')
                  }}
                  className="rounded-xl border border-line p-3 text-left transition hover:border-brand disabled:opacity-40"
                >
                  <p className="flex items-center justify-between text-xs font-bold text-muted uppercase">
                    {m.label}
                    {m.key === data.mostExpensiveMonth?.key && <Badge tone="danger">Top</Badge>}
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-ink tabular">{formatINR(m.total, { whole: true })}</p>
                  <p className="text-[11px] text-muted">{m.count} txns</p>
                </button>
              ))}
            </div>
          </Card>

          <Breakdowns report={r} periodLabel={String(year)} />
          <ReportTransactions report={r} title={`All ${year} transactions`} />
        </>
      )}
    </div>
  )
}
