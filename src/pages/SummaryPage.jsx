import { CalendarDays, CalendarRange, CreditCard, HelpCircle, LineChart, MapPin, Receipt, Scissors, Sun, TrendingUp, Users, BarChart3 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExportMenu } from '../components/common/ExportMenu'
import { Card, CardHeader, Delta, EmptyState, Input, PageHeader, Segmented } from '../components/common/ui'
import { useData } from '../context/DataContext'
import { dailyDocument, monthlyDocument, weeklyDocument, yearlyDocument } from '../services/reportService'
import { answerQuestions, buildInsights } from '../utils/calculations/insights'
import { buildDailyReport, buildDashboardSummary, buildMonthlyReport, buildWeeklyReport, buildYearlyReport } from '../utils/calculations/reports'
import { formatINR, formatPercent } from '../utils/currency'
import { format, formatDisplayDate, fromISODate, monthRange, startOfMonth, weeksOfMonth, yearRange } from '../utils/date'

function PeriodCard({ icon: Icon, question, value, delta, deltaLabel, children, download }) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand-ink">
          <Icon className="h-4 w-4" />
        </span>
        {download}
      </div>
      <p className="mt-4 text-xs font-semibold text-muted">{question}</p>
      <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink tabular">{value}</p>
      <div className="mt-2">
        <Delta pct={delta} label={deltaLabel} />
      </div>
      {children}
    </Card>
  )
}

function QA({ icon: Icon, q, children }) {
  return (
    <li className="flex gap-3 py-4">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink">{q}</p>
        <div className="mt-1 text-sm text-ink-2">{children}</div>
      </div>
    </li>
  )
}

export default function SummaryPage() {
  const { analyticsExpenses: expenses, ctx, today, debts, recurring } = useData()
  const [scope, setScope] = useState('month')
  const [dayISO, setDayISO] = useState(today)
  const t = fromISODate(today)
  const summary = useMemo(() => buildDashboardSummary(expenses, today), [expenses, today])

  const scopeRange = scope === 'month' ? monthRange(t) : scope === 'year' ? yearRange(t) : { start: '0000-01-01', end: today }
  const answers = useMemo(() => answerQuestions(expenses, ctx, scopeRange, today), [expenses, ctx, scopeRange.start, scopeRange.end, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const insights = useMemo(() => buildInsights({ expenses, debts, recurring, ctx, today }), [expenses, debts, recurring, ctx, today])
  const habit = insights.facts.find((f) => f.id === 'mtd' || f.id === '3m-trend')
  const scopeLabel = { month: format(t, 'MMMM yyyy'), year: format(t, 'yyyy'), all: 'all time' }[scope]

  const weekIdx = (weeksOfMonth(t).find((w) => today >= w.start && today <= w.end) ?? { index: 1 }).index

  if (!expenses.length)
    return (
      <Card>
        <EmptyState icon={Receipt} title="Nothing to summarise yet" description="Once you add expenses, this page answers where your money goes and lets you download daily, weekly, monthly and yearly reports." />
      </Card>
    )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Your financial summary" description="Straight answers from your data, plus report downloads for any day, week, month or year." />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PeriodCard
          icon={Sun}
          question="How much did I spend today?"
          value={formatINR(summary.today.current)}
          delta={summary.today.pct}
          deltaLabel="vs yesterday"
          download={<ExportMenu size="sm" variant="ghost" label="" getDocument={() => dailyDocument(buildDailyReport(expenses, ctx, dayISO, today), ctx, dayISO)} />}
        >
          <div className="mt-4 flex items-center gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted">Daily report for</span>
            <Input type="date" max={today} value={dayISO} onChange={(e) => setDayISO(e.target.value || today)} className="h-8 flex-1 text-xs" aria-label="Day for daily report" />
          </div>
        </PeriodCard>
        <PeriodCard icon={CalendarDays} question="How much did I spend this week?" value={formatINR(summary.week.current)} delta={summary.week.pct} deltaLabel="vs same days last week" download={<ExportMenu size="sm" variant="ghost" label="" getDocument={() => weeklyDocument(buildWeeklyReport(expenses, ctx, startOfMonth(t), weekIdx, today), ctx)} />}>
          <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
            Week of {formatDisplayDate(summary.week.range.start, 'dd MMM')} (Mon) · <Link to="/reports/weekly" className="tap-link font-semibold text-brand">open report</Link>
          </p>
        </PeriodCard>
        <PeriodCard icon={CalendarRange} question="How much did I spend this month?" value={formatINR(summary.month.current)} delta={summary.month.pct} deltaLabel="vs same days last month" download={<ExportMenu size="sm" variant="ghost" label="" getDocument={() => monthlyDocument(buildMonthlyReport(expenses, ctx, t, today), ctx)} />}>
          <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
            {format(t, 'MMMM yyyy')} · <Link to="/reports/monthly" className="tap-link font-semibold text-brand">open report</Link>
          </p>
        </PeriodCard>
        <PeriodCard icon={BarChart3} question="How much did I spend this year?" value={formatINR(summary.year.current)} delta={summary.year.pct} deltaLabel="vs same point last year" download={<ExportMenu size="sm" variant="ghost" label="" getDocument={() => yearlyDocument(buildYearlyReport(expenses, ctx, t, today), ctx)} />}>
          <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
            {format(t, 'yyyy')} so far · <Link to="/reports/yearly" className="tap-link font-semibold text-brand">open report</Link>
          </p>
        </PeriodCard>
      </section>

      <Card>
        <CardHeader
          icon={HelpCircle}
          title="Your questions, answered"
          subtitle={`Calculated from ${scopeLabel}`}
          action={<Segmented size="sm" ariaLabel="Scope" value={scope} onChange={setScope} options={[{ value: 'month', label: 'This month' }, { value: 'year', label: 'This year' }, { value: 'all', label: 'All time' }]} />}
        />
        <div className="px-5 pb-2">
          {!answers ? (
            <EmptyState compact title={`No spending in ${scopeLabel}`} description="Try a wider scope." />
          ) : (
            <ol className="divide-y divide-line">
              <QA icon={MapPin} q="1. Where am I spending the most money?">
                <b className="text-ink">{answers.topCategory.name}</b> — {formatINR(answers.topCategory.total)} ({answers.topCategory.pct.toFixed(1)}% of {formatINR(answers.total)}).
                {answers.categories[1] && (
                  <>
                    {' '}
                    Next: {answers.categories[1].name} ({formatINR(answers.categories[1].total)}){answers.categories[2] && `, ${answers.categories[2].name} (${formatINR(answers.categories[2].total)})`}.
                  </>
                )}
              </QA>
              <QA icon={Users} q="2. Who am I spending the most money with?">
                {answers.topPerson ? (
                  <>
                    <b className="text-ink">{answers.topPerson.name}</b> — {formatINR(answers.topPerson.total)} across {answers.topPerson.count} shared expense{answers.topPerson.count === 1 ? '' : 's'}
                    {answers.topPerson.owes > 0 && <> · still owes you {formatINR(answers.topPerson.owes)}</>}.
                  </>
                ) : (
                  'No people were tagged on expenses in this period.'
                )}
              </QA>
              <QA icon={Receipt} q="3. Which category consumes most of my money?">
                {answers.topCategory.name} takes {answers.topCategory.pct.toFixed(1)}% of spending, over {answers.topCategory.count} transaction{answers.topCategory.count === 1 ? '' : 's'}.
              </QA>
              <QA icon={CreditCard} q="4. Which payment method do I use most?">
                <b className="text-ink">{answers.topPayment.name}</b> — {answers.topPayment.count} transactions, {formatINR(answers.topPayment.total)} ({answers.topPayment.pct.toFixed(1)}%).
              </QA>
              <QA icon={LineChart} q="5. How are my spending habits changing?">
                {habit ? (
                  <>
                    {habit.detail} <span className="text-xs text-muted">({habit.basis})</span>
                  </>
                ) : (
                  'Not enough history yet to compare with a previous period.'
                )}
                {summary.year.pct !== null && <span className="block text-xs text-muted">Year to date: {formatPercent(summary.year.pct)} vs the same point last year.</span>}
              </QA>
              <QA icon={TrendingUp} q="6. Which days are the most expensive?">
                {answers.topWeekday.name}s are your costliest weekday ({formatINR(answers.topWeekday.total)} total).
                {answers.topDays.length > 0 && <> Top single days: {answers.topDays.map((d) => `${formatDisplayDate(d.date, 'dd MMM')} (${formatINR(d.total, { whole: true })})`).join(', ')}.</>}
              </QA>
              <QA icon={Scissors} q="7. Where can I reduce unnecessary expenses?">
                {insights.suggestions.length ? (
                  <ul className="mt-1 flex list-disc flex-col gap-1 pl-4">
                    {insights.suggestions.slice(0, 4).map((s) => (
                      <li key={s.id}>
                        <b className="text-ink">{s.title}.</b> {s.detail}
                      </li>
                    ))}
                  </ul>
                ) : (
                  'No clear savings pattern found in your data yet — that’s a good sign. Suggestions appear here only when the numbers support them.'
                )}
                <span className="mt-1 block text-xs text-muted">These are suggestions based on rules, not financial advice.</span>
              </QA>
            </ol>
          )}
        </div>
      </Card>
    </div>
  )
}
