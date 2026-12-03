import { CalendarCheck, CalendarMinus, CreditCard, Layers, PieChart, Receipt, Users } from 'lucide-react'
import { formatINR } from '../../utils/currency'
import { formatDisplayDate } from '../../utils/date'
import { DonutWithLegend, PAYMENT_COLORS } from '../charts/Charts'
import { Card, CardHeader, ColorDot, Delta, EmptyState, RankList, StatCard } from '../common/ui'
import { ExpenseTable } from '../expenses/ExpenseTable'

/** Standard headline cards for any period report. */
export function ReportStats({ report, comparison, comparisonLabel, extra = [], avgMode = 'calendar' }) {
  const avg = avgMode === 'elapsed' ? report.avgPerElapsedDay : report.avgPerCalendarDay
  const avgDays = avgMode === 'elapsed' ? report.elapsedDays : report.calendarDays
  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard index={0} label="Total spent" icon={Receipt} value={formatINR(report.total)} delta={comparison?.pct} deltaLabel={comparisonLabel} />
      <StatCard index={1} label="Transactions" icon={Layers} accent="neutral" value={report.count.toLocaleString('en-IN')} hint={`avg ${formatINR(report.avgTransaction)} each`} />
      <StatCard
        index={2}
        label="Avg. per day"
        icon={CalendarCheck}
        accent="owed"
        value={formatINR(avg)}
        hint={`÷ ${avgDays} ${avgMode === 'elapsed' ? 'elapsed' : 'calendar'} day${avgDays === 1 ? '' : 's'}${report.elapsedDays !== report.calendarDays && avgMode === 'calendar' ? ` · ${formatINR(report.avgPerElapsedDay)}/day so far` : ''}`}
      />
      <StatCard index={3} label="Top category" icon={PieChart} accent="success" value={report.topCategory ? report.topCategory.name : '—'} hint={report.topCategory ? `${formatINR(report.topCategory.total)} · ${report.topCategory.pct.toFixed(1)}%` : 'No spending'} />
      {extra}
    </section>
  )
}

function ExtremeItem({ icon: Icon, label, day, tone }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface-2/70 p-3">
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}>
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <p className="text-xs text-muted">{label}</p>
        {day ? (
          <p className="text-sm font-bold text-ink">
            {formatDisplayDate(day.date, 'EEE, dd MMM')} · <span className="tabular">{formatINR(day.total)}</span>
          </p>
        ) : (
          <p className="text-sm font-semibold text-muted">—</p>
        )}
      </div>
    </div>
  )
}

export function DayExtremes({ report }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <ExtremeItem icon={CalendarCheck} label="Highest spending day" day={report.highest} tone="bg-danger-soft text-danger" />
      <ExtremeItem icon={CalendarMinus} label="Lowest spending day (with spending)" day={report.lowest} tone="bg-success-soft text-success" />
      <div className="flex items-center gap-3 rounded-xl bg-surface-2/70 p-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand-ink">
          <CalendarCheck className="h-4 w-4" />
        </span>
        <div>
          <p className="text-xs text-muted">Days with / without spending</p>
          <p className="text-sm font-bold text-ink tabular">
            {report.activeDays} / {report.noSpendDays}
          </p>
        </div>
      </div>
    </div>
  )
}

export function Breakdowns({ report, periodLabel }) {
  if (!report.count) return null
  return (
    <>
      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader icon={PieChart} title="Category-wise" subtitle={periodLabel} />
          <div className="p-5">
            <DonutWithLegend rows={report.categories} />
          </div>
        </Card>
        <Card>
          <CardHeader icon={CreditCard} title="Payment-method-wise" subtitle={periodLabel} />
          <div className="p-5">
            <DonutWithLegend rows={report.payments} colorFor={(p) => PAYMENT_COLORS[p.id]} />
          </div>
        </Card>
      </section>
      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader icon={Users} title="Person-wise" subtitle="Full amount of expenses shared with each person" />
          <div className="p-5">
            <RankList rows={report.people.slice(0, 8)} renderMeta={(p) => (p.owes ? `owes ${formatINR(p.owes)}` : `${p.count}×`)} emptyText="No people tagged in this period." />
          </div>
        </Card>
        <Card>
          <CardHeader icon={Layers} title="Subcategories" subtitle={periodLabel} />
          <div className="p-5">
            {report.subcategories.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {report.subcategories.slice(0, 10).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <ColorDot color={s.color} />
                      <span className="truncate text-muted">{s.categoryName} ›</span>
                      <span className="truncate font-semibold text-ink">{s.name}</span>
                    </span>
                    <span className="font-bold text-ink tabular">{formatINR(s.total)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted">No subcategories used in this period.</p>
            )}
          </div>
        </Card>
      </section>
    </>
  )
}

export function ReportTransactions({ report, title = 'Transactions' }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader icon={Receipt} title={title} subtitle={`${report.count} transactions · ${formatINR(report.total)}`} className="pb-4" />
      <ExpenseTable rows={report.transactions} pageSize={10} emptyTitle="No transactions in this period" />
    </Card>
  )
}

export function ComparisonPill({ comparison, label }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Delta pct={comparison.pct} />
      <span className="text-muted">
        {comparison.pct === null ? `No spending ${label}` : `${comparison.diff >= 0 ? 'more' : 'less'} than ${label} (${formatINR(Math.abs(comparison.diff))})`}
      </span>
    </div>
  )
}

export function NoData({ label }) {
  return (
    <Card>
      <EmptyState icon={Receipt} title={`No spending recorded for ${label}`} description="Pick another period, or add expenses dated in this period." />
    </Card>
  )
}
