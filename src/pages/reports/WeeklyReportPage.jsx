import { motion } from 'framer-motion'
import { BarChart3, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BarsChart } from '../../components/charts/Charts'
import { ExportMenu } from '../../components/common/ExportMenu'
import { Badge, Button, Card, CardHeader, cx, PageHeader } from '../../components/common/ui'
import { Breakdowns, ComparisonPill, DayExtremes, NoData, ReportStats, ReportTransactions } from '../../components/reports/ReportParts'
import { useData } from '../../context/DataContext'
import { useUI } from '../../context/UIContext'
import { weeklyDocument } from '../../services/reportService'
import { buildWeeklyReport } from '../../utils/calculations/reports'
import { formatINR, formatINRCompact } from '../../utils/currency'
import { addMonths, format, formatDisplayDate, weeksOfMonth } from '../../utils/date'

function defaultWeekIndex(month, today) {
  const weeks = weeksOfMonth(month)
  return (weeks.find((w) => today >= w.start && today <= w.end) ?? weeks[0]).index
}

export default function WeeklyReportPage() {
  const { analyticsExpenses: expenses, ctx, today } = useData()
  const { selectedMonth, setSelectedMonth } = useUI()
  const [weekIndex, setWeekIndex] = useState(() => defaultWeekIndex(selectedMonth, today))
  const [pendingLast, setPendingLast] = useState(false)

  useEffect(() => {
    if (pendingLast) {
      setWeekIndex(weeksOfMonth(selectedMonth).length)
      setPendingLast(false)
    } else setWeekIndex(defaultWeekIndex(selectedMonth, today))
  }, [selectedMonth]) // eslint-disable-line react-hooks/exhaustive-deps

  const data = useMemo(() => buildWeeklyReport(expenses, ctx, selectedMonth, weekIndex, today), [expenses, ctx, selectedMonth, weekIndex, today])
  const { weeks, selected, report } = data
  const maxWeek = Math.max(...weeks.map((w) => w.total), 1)
  const atLatest = selected.end >= today

  const prev = () => {
    if (selected.index > 1) setWeekIndex(selected.index - 1)
    else {
      setPendingLast(true)
      setSelectedMonth(addMonths(selectedMonth, -1))
    }
  }
  const next = () => {
    if (selected.index < weeks.length) setWeekIndex(selected.index + 1)
    else setSelectedMonth(addMonths(selectedMonth, 1))
  }

  const dayData = report.series.map((d) => ({ key: d.date, label: formatDisplayDate(d.date, 'EEE dd'), total: d.total, count: d.count }))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${format(selectedMonth, 'MMMM yyyy')} · weekly`}
        description="Real calendar weeks, Monday to Sunday. Weeks that start or end in another month are shown as partial weeks."
        actions={<ExportMenu label="Download week" disabled={!report.count} getDocument={() => weeklyDocument(data, ctx)} />}
      />

      {/* Week selector */}
      <Card className="p-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" icon={ChevronLeft} onClick={prev} aria-label="Previous week" />
          <div className="grid flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
            {weeks.map((w) => {
              const active = w.index === selected.index
              return (
                <button key={w.index} type="button" disabled={w.isFuture} onClick={() => setWeekIndex(w.index)} className={cx('relative flex flex-col items-start gap-1 overflow-hidden rounded-xl border p-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40', active ? 'border-brand bg-brand-soft' : 'border-line hover:border-line-strong')}>
                  <span className={cx('text-xs font-bold', active ? 'text-brand-ink' : 'text-ink')}>
                    {w.label} {w.isPartial && <span className="font-medium text-muted">· {w.days}d</span>}
                  </span>
                  <span className="hidden text-[11px] text-muted sm:block">{w.rangeLabel}</span>
                  <span className="text-xs font-bold text-ink tabular sm:text-sm">{formatINRCompact(w.total)}</span>
                  <span className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-surface-2">
                    <motion.span className="block h-full rounded-full bg-brand" initial={{ width: 0 }} animate={{ width: `${(w.total / maxWeek) * 100}%` }} transition={{ duration: 0.5 }} />
                  </span>
                </button>
              )
            })}
          </div>
          <Button variant="ghost" size="icon" icon={ChevronRight} onClick={next} disabled={atLatest} aria-label="Next week" />
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-extrabold text-ink">
            {formatDisplayDate(selected.start, 'dd MMM')} – {formatDisplayDate(selected.end, 'dd MMM yyyy')}
          </h2>
          {selected.isPartial && <Badge tone="owed">Partial week · {selected.days} days</Badge>}
          {selected.end >= today && selected.start <= today && <Badge tone="brand">In progress</Badge>}
        </div>
        <ComparisonPill comparison={data.comparison} label={`the previous week (${formatDisplayDate(data.previous.start, 'dd MMM')}–${formatDisplayDate(data.previous.end, 'dd MMM')}: ${formatINR(data.previous.total)})`} />
      </div>

      {!report.count ? (
        <NoData label="this week" />
      ) : (
        <>
          <ReportStats report={report} comparison={data.comparison} comparisonLabel="vs previous week" avgMode={selected.end > today ? 'elapsed' : 'calendar'} />
          <Card>
            <CardHeader icon={BarChart3} title="Day by day" subtitle="Each day of the selected week" />
            <div className="px-2 pt-4 pb-3 sm:px-4">
              <BarsChart data={dayData} height={220} labelFormatter={(p) => formatDisplayDate(p.key, 'EEEE, dd MMM yyyy')} highlightKey={report.highest?.date} />
            </div>
            <div className="px-5 pb-5">
              <DayExtremes report={report} />
            </div>
          </Card>
          <Breakdowns report={report} periodLabel={`${formatDisplayDate(selected.start, 'dd MMM')} – ${formatDisplayDate(selected.end, 'dd MMM')}`} />
          <ReportTransactions report={report} />
        </>
      )}
    </div>
  )
}
