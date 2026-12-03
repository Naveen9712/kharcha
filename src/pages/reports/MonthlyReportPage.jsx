import { BarChart3, CalendarDays, TrendingUp } from 'lucide-react'
import { useMemo } from 'react'
import { BarsChart } from '../../components/charts/Charts'
import { ExportMenu } from '../../components/common/ExportMenu'
import { Badge, Card, CardHeader, ColorDot, Delta, PageHeader } from '../../components/common/ui'
import { Breakdowns, ComparisonPill, DayExtremes, NoData, ReportStats, ReportTransactions } from '../../components/reports/ReportParts'
import { useData } from '../../context/DataContext'
import { useUI } from '../../context/UIContext'
import { monthlyDocument } from '../../services/reportService'
import { buildMonthlyReport } from '../../utils/calculations/reports'
import { formatINR } from '../../utils/currency'
import { formatDisplayDate } from '../../utils/date'

export default function MonthlyReportPage() {
  const { analyticsExpenses: expenses, ctx, today } = useData()
  const { selectedMonth } = useUI()
  const data = useMemo(() => buildMonthlyReport(expenses, ctx, selectedMonth, today), [expenses, ctx, selectedMonth, today])
  const r = data.report
  const dayData = r.series.map((d) => ({ key: d.date, label: formatDisplayDate(d.date, 'dd'), total: d.total, count: d.count }))
  const weekData = data.weeks.map((w) => ({ key: w.start, label: `${w.label}${w.isPartial ? '*' : ''}`, total: w.total, count: w.count, rangeLabel: w.rangeLabel }))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={data.month}
        description="Pick any month — including past years — from the month selector at the top."
        actions={
          <>
            {data.isCurrent && <Badge tone="brand">Month in progress</Badge>}
            <ExportMenu label="Download month" disabled={!r.count} getDocument={() => monthlyDocument(data, ctx)} />
          </>
        }
      />

      <div className="flex flex-col gap-1">
        <ComparisonPill comparison={data.comparison} label={`${data.previousLabel} (full month)`} />
        {data.toDate && <ComparisonPill comparison={data.toDate} label={`the same days of ${data.previousLabel}`} />}
      </div>

      {!r.count ? (
        <NoData label={data.month} />
      ) : (
        <>
          <ReportStats report={r} comparison={data.isCurrent ? data.toDate : data.comparison} comparisonLabel={data.isCurrent ? 'vs same days last month' : `vs ${data.previousLabel}`} />

          <section className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
            <Card>
              <CardHeader icon={BarChart3} title="Daily spending" subtitle={data.isCurrent ? 'Up to today' : 'Every day of the month'} />
              <div className="px-2 pt-4 pb-3 sm:px-4">
                <BarsChart data={dayData} height={230} labelFormatter={(p) => formatDisplayDate(p.key, 'EEEE, dd MMM yyyy')} highlightKey={r.highest?.date} />
              </div>
              <div className="px-5 pb-5">
                <DayExtremes report={r} />
              </div>
            </Card>
            <Card>
              <CardHeader icon={CalendarDays} title="Week by week" subtitle="Mon–Sun calendar weeks · * partial week" />
              <div className="px-2 pt-4 pb-1 sm:px-4">
                <BarsChart data={weekData} height={180} labelFormatter={(p) => `${p.label.replace('*', '')} · ${p.rangeLabel}`} />
              </div>
              <ul className="divide-y divide-line px-5 pb-4">
                {data.weeks.map((w) => (
                  <li key={w.index} className="flex items-center justify-between py-2 text-sm">
                    <span className="text-ink-2">
                      <b className="text-ink">{w.label}</b> · {w.rangeLabel} {w.isPartial && <span className="text-xs text-muted">({w.days}d)</span>}
                    </span>
                    <span className="font-bold text-ink tabular">{formatINR(w.total)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>

          <Breakdowns report={r} periodLabel={data.month} />

          <Card>
            <CardHeader icon={TrendingUp} title="Category change vs previous month" subtitle={data.categoryChangeBasis === 'same-days' ? `${data.month} so far vs the same days of ${data.previousLabel}` : `${data.month} vs ${data.previousLabel} (full months)`} />
            <div className="overflow-x-auto p-5 pt-3">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-bold text-muted uppercase">
                    <th className="py-2">Category</th>
                    <th className="py-2 text-right">{data.previousLabel}{data.categoryChangeBasis === 'same-days' ? ' (same days)' : ''}</th>
                    <th className="py-2 text-right">{data.month}</th>
                    <th className="py-2 text-right">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.categoryChanges.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2">
                        <span className="flex items-center gap-2 font-semibold text-ink">
                          <ColorDot color={c.color} /> {c.name}
                        </span>
                      </td>
                      <td className="py-2 text-right text-ink-2 tabular">{formatINR(c.previous)}</td>
                      <td className="py-2 text-right font-bold text-ink tabular">{formatINR(c.total)}</td>
                      <td className="py-2 text-right">{c.previous ? <Delta pct={c.change} /> : <span className="text-xs text-muted">new</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <ReportTransactions report={r} />
        </>
      )}
    </div>
  )
}
