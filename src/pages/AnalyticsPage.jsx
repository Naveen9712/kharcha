import { motion } from 'framer-motion'
import { BarChart3, Calculator, Info, Lightbulb, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import { useMemo } from 'react'
import { BarsChart } from '../components/charts/Charts'
import { Badge, Card, CardHeader, ColorDot, cx, Delta, EmptyState, PageHeader } from '../components/common/ui'
import { useData } from '../context/DataContext'
import { byWeekday } from '../utils/calculations/aggregate'
import { buildInsights, categoryChanges } from '../utils/calculations/insights'
import { formatINR } from '../utils/currency'
import { formatDisplayDate } from '../utils/date'

function InsightCard({ item, index }) {
  const isFact = item.kind === 'fact'
  const Icon = isFact ? (item.trend === 'up' ? TrendingUp : item.trend === 'down' ? TrendingDown : Calculator) : Lightbulb
  return (
    <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
      <Card className={cx('h-full p-4', !isFact && 'border-owed/25 bg-gradient-to-br from-owed-soft/50 to-surface')}>
        <div className="flex items-start gap-3">
          <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', isFact ? 'bg-brand-soft text-brand-ink' : 'bg-owed-soft text-owed')}>
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-ink">{item.title}</p>
              <Badge tone={isFact ? 'brand' : 'owed'}>{isFact ? 'Fact' : 'Suggestion'}</Badge>
            </div>
            <p className="mt-1 text-sm text-ink-2">{item.detail}</p>
            {item.basis && <p className="mt-2 text-[11px] text-muted">Based on: {item.basis}</p>}
          </div>
        </div>
      </Card>
    </motion.li>
  )
}

export default function AnalyticsPage() {
  const { analyticsExpenses: expenses, debts, recurring, ctx, today } = useData()
  const insights = useMemo(() => buildInsights({ expenses, debts, recurring, ctx, today }), [expenses, debts, recurring, ctx, today])
  const weekday = useMemo(() => byWeekday(expenses).map((d) => ({ ...d, key: d.name, label: d.name })), [expenses])
  const changes = useMemo(() => categoryChanges(expenses, ctx, today), [expenses, ctx, today])
  const topDay = [...weekday].sort((a, b) => b.total - a.total)[0]

  if (!expenses.length)
    return (
      <Card>
        <EmptyState icon={Sparkles} title="No insights yet" description="Insights are calculated only from expenses you've recorded — nothing is guessed. Add a few expenses to get started." />
      </Card>
    )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Smart insights" description="Rule-based analysis of your own data. Facts are calculated numbers; suggestions are clearly marked and only appear when there's enough data." />

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
          <Calculator className="h-4 w-4 text-brand" /> Calculated facts
        </h2>
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {insights.facts.map((f, i) => (
            <InsightCard key={f.id} item={f} index={i} />
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
          <Lightbulb className="h-4 w-4 text-owed" /> Suggestions
        </h2>
        {insights.suggestions.length ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {insights.suggestions.map((s, i) => (
              <InsightCard key={s.id} item={s} index={i} />
            ))}
          </ul>
        ) : (
          <Card className="p-5 text-sm text-muted">No suggestions right now — none of the savings rules found a clear pattern in your data.</Card>
        )}
        {insights.notes.length > 0 && (
          <div className="mt-3 flex flex-col gap-1.5 rounded-xl border border-line bg-surface-2/60 p-3">
            {insights.notes.map((n) => (
              <p key={n} className="flex items-start gap-2 text-xs text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {n}
              </p>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader icon={BarChart3} title="Which days do you spend the most?" subtitle={`All recorded spending by weekday${topDay?.total ? ` · ${topDay.name} is highest` : ''}`} />
          <div className="px-2 pt-4 pb-3 sm:px-4">
            <BarsChart data={weekday} height={240} highlightKey={topDay?.total ? topDay.key : undefined} labelFormatter={(p) => `${p.name} (all weeks)`} />
          </div>
        </Card>
        <Card>
          <CardHeader
            icon={TrendingUp}
            title="Which categories increased?"
            subtitle={`${formatDisplayDate(changes.currentRange.start, 'dd MMM')}–${formatDisplayDate(changes.currentRange.end, 'dd MMM')} vs ${formatDisplayDate(changes.previousRange.start, 'dd MMM')}–${formatDisplayDate(changes.previousRange.end, 'dd MMM')}`}
          />
          <div className="p-5 pt-3">
            {changes.rows.length ? (
              <ul className="divide-y divide-line">
                {changes.rows.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="flex min-w-0 items-center gap-2 font-semibold text-ink">
                      <ColorDot color={c.color} />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 sm:gap-3">
                      <span className="hidden text-xs text-muted tabular sm:inline">{formatINR(c.previous, { whole: true })} →</span>
                      <span className="font-bold text-ink tabular">{formatINR(c.current, { whole: true })}</span>
                      <span className="min-w-16 text-right">{c.previous ? <Delta pct={c.pct} /> : <Badge tone="neutral">new</Badge>}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted">No spending this month or the same days last month.</p>
            )}
          </div>
        </Card>
      </section>
    </div>
  )
}
