import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatINR, formatINRCompact } from '../../utils/currency'
import { ColorDot, cx } from '../common/ui'

// Validated categorical order (dataviz reference palette). Payment methods map to fixed slots
// so a method keeps its colour regardless of rank or filtering.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
export const PAYMENT_COLORS = { upi: SERIES[0], cash: SERIES[1], debit_card: SERIES[2], credit_card: SERIES[3], bank_transfer: SERIES[6], other: '#94a3b8' }
const OTHER_COLOR = '#94a3b8'

const axisProps = { tick: { fill: 'var(--muted)', fontSize: 11 }, tickLine: false, axisLine: false }

function ChartTooltip({ active, payload, label, labelFormatter, valueLabel = 'Spent' }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      <p className="font-semibold text-muted">{labelFormatter ? labelFormatter(p, label) : label}</p>
      <p className="mt-0.5 text-sm font-extrabold text-ink tabular">{formatINR(p.total)}</p>
      <p className="text-muted">
        {p.count ?? 0} transaction{p.count === 1 ? '' : 's'} · {valueLabel}
      </p>
    </div>
  )
}

/** Single-series area trend (daily/weekly/monthly/yearly). */
export function TrendChart({ data, height = 260, labelFormatter }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey="label" {...axisProps} minTickGap={18} />
        <YAxis {...axisProps} width={56} tickFormatter={(v) => formatINRCompact(v)} />
        <Tooltip content={<ChartTooltip labelFormatter={labelFormatter} />} cursor={{ stroke: 'var(--line-strong)', strokeDasharray: '3 3' }} />
        <Area type="monotone" dataKey="total" stroke="var(--brand)" strokeWidth={2} fill="url(#trendFill)" activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)' }} animationDuration={700} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/** Single-series bars. `highlightKey` emphasises one bar (e.g. the current month). */
export function BarsChart({ data, height = 240, highlightKey, labelFormatter, color = 'var(--brand)', onBarClick }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={4} />
        <YAxis {...axisProps} width={56} tickFormatter={(v) => formatINRCompact(v)} />
        <Tooltip content={<ChartTooltip labelFormatter={labelFormatter} />} cursor={{ fill: 'var(--surface-2)' }} />
        <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={44} animationDuration={600} onClick={onBarClick ? (d) => onBarClick(d.payload ?? d) : undefined} style={onBarClick ? { cursor: 'pointer' } : undefined}>
          {data.map((d) => (
            <Cell key={d.key} fill={color} fillOpacity={highlightKey && d.key !== highlightKey ? 0.45 : 1} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Fold rows past `max - 1` into a single "Other" slice so the donut never exceeds `max` colours. */
export function foldRows(rows, max = 8) {
  if (rows.length <= max) return rows
  const head = rows.slice(0, max - 1)
  const tail = rows.slice(max - 1)
  const total = tail.reduce((a, r) => a + r.total, 0)
  const all = rows.reduce((a, r) => a + r.total, 0)
  return [...head, { id: '__other', name: `Other (${tail.length})`, color: OTHER_COLOR, total, count: tail.reduce((a, r) => a + r.count, 0), pct: all ? (total / all) * 100 : 0 }]
}

/** Donut + legend list (legend carries names, amounts and %, so identity is never colour-only). */
export function DonutWithLegend({ rows, colorFor = (r) => r.color, centerLabel = 'Total', height = 200 }) {
  const folded = foldRows(rows)
  const total = rows.reduce((a, r) => a + r.total, 0)
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
      <div className="relative mx-auto" style={{ width: height, height }}>
        <PieChart width={height} height={height}>
            <Pie data={folded} dataKey="total" nameKey="name" innerRadius="64%" outerRadius="96%" paddingAngle={folded.length > 1 ? 2 : 0} stroke="var(--surface)" strokeWidth={2} cornerRadius={4} animationDuration={700}>
              {folded.map((r) => (
                <Cell key={r.id} fill={r.id === '__other' ? OTHER_COLOR : colorFor(r)} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-pop">
                    <p className="font-semibold text-ink">{payload[0].payload.name}</p>
                    <p className="font-extrabold text-ink tabular">{formatINR(payload[0].payload.total)}</p>
                    <p className="text-muted">{payload[0].payload.pct.toFixed(1)}% · {payload[0].payload.count} txns</p>
                  </div>
                ) : null
              }
            />
        </PieChart>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[10px] font-bold tracking-wide text-muted uppercase">{centerLabel}</p>
            <p className="text-base font-extrabold text-ink tabular">{formatINRCompact(total)}</p>
          </div>
        </div>
      </div>
      <ul className="flex flex-col gap-2">
        {folded.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <ColorDot color={r.id === '__other' ? OTHER_COLOR : colorFor(r)} />
              <span className="truncate font-semibold text-ink">{r.name}</span>
            </span>
            <span className="flex shrink-0 items-baseline gap-2">
              <span className="font-bold text-ink tabular">{formatINR(r.total, { whole: true })}</span>
              <span className={cx('w-12 text-right text-xs text-muted tabular')}>{r.pct.toFixed(1)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
