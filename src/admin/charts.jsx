import { format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { num } from './format'

// Validated categorical order (same palette as the app's charts): blue, orange, aqua.
// Each series keeps its slot whatever is filtered, and every chart has a legend + tooltip.
export const C = { blue: '#257de0', orange: '#f47230', aqua: '#00b894', violet: '#6a4ce2', gray: '#94a3b8' }

const axis = { tick: { fill: 'var(--muted)', fontSize: 11 }, tickLine: false, axisLine: false }

/** Roll a daily series up into weeks (Mon–Sun) or months. Sum fields add up; level fields keep the last value. */
export function bucket(series, unit, { sum = [], level = [] }) {
  if (unit === 'day') return series.map((d) => ({ ...d, label: format(parseISO(d.date), 'dd MMM') }))
  const out = new Map()
  for (const d of series) {
    const dt = parseISO(d.date)
    const start = unit === 'week' ? startOfWeek(dt, { weekStartsOn: 1 }) : startOfMonth(dt)
    const key = format(start, 'yyyy-MM-dd')
    const row = out.get(key) || { date: key, label: unit === 'week' ? `${format(start, 'dd MMM')}` : format(start, 'MMM yyyy'), days: 0 }
    for (const f of sum) row[f] = (row[f] || 0) + (d[f] || 0)
    for (const f of level) row[f] = d[f]
    row.days += 1
    out.set(key, row)
  }
  return [...out.values()]
}

function Tip({ active, payload, label, series, title }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      <p className="mb-1 font-semibold text-muted">{title ? title(row) : label}</p>
      {series.map((s) => (
        <p key={s.key} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-ink-2">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            {s.label}
          </span>
          <span className="font-bold text-ink tabular">{num(row[s.key])}</span>
        </p>
      ))}
    </div>
  )
}

/** Legend that doubles as a direct label: series name + its latest value. */
export function Legend({ series, data }) {
  const last = data?.[data.length - 1]
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5 text-xs text-ink-2">
          <span className="h-0.5 w-4 rounded-full" style={{ background: s.color, height: s.bar ? 10 : 2, width: s.bar ? 10 : 16, borderRadius: s.bar ? 3 : 2 }} />
          {s.label}
          {last && <span className="font-bold text-ink tabular">{num(last[s.key])}</span>}
        </li>
      ))}
    </ul>
  )
}

export function LinesChart({ data, series, height = 260, title }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey="label" {...axis} minTickGap={22} />
        <YAxis {...axis} allowDecimals={false} width={44} />
        <Tooltip content={<Tip series={series} title={title} />} cursor={{ stroke: 'var(--line-strong)', strokeDasharray: '3 3' }} />
        {series.map((s) => (
          <Line
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.label}
            stroke={s.color}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

export function AreaTrend({ data, dataKey, label, color = C.blue, height = 260, title }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id={`fill-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey="label" {...axis} minTickGap={22} />
        <YAxis {...axis} allowDecimals={false} width={44} domain={[(min) => Math.max(0, Math.floor(min * 0.9)), 'auto']} />
        <Tooltip content={<Tip series={[{ key: dataKey, label, color }]} title={title} />} cursor={{ stroke: 'var(--line-strong)', strokeDasharray: '3 3' }} />
        <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} fill={`url(#fill-${dataKey})`} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/** One series, or two stacked (a 2px surface gap separates the segments). */
export function BarsChart({ data, series, height = 240, title }) {
  const stacked = series.length > 1
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey="label" {...axis} minTickGap={14} />
        <YAxis {...axis} allowDecimals={false} width={44} />
        <Tooltip content={<Tip series={series} title={title} />} cursor={{ fill: 'var(--surface-2)' }} />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId={stacked ? 'a' : undefined}
            fill={s.color}
            stroke={stacked ? 'var(--surface)' : undefined}
            strokeWidth={stacked ? 2 : 0}
            radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0}
            maxBarSize={40}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Horizontal 100% bar for a part-to-whole split, with a labelled legend underneath. */
export function ShareBar({ parts, total }) {
  return (
    <div>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <span
              key={p.label}
              className="h-full first:rounded-l-full last:rounded-r-full"
              style={{ width: `${(p.value / Math.max(total, 1)) * 100}%`, background: p.color }}
              title={`${p.label}: ${num(p.value)}`}
            />
          ))}
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center justify-between gap-2 rounded-xl bg-surface-2/60 px-3 py-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-ink-2">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.color }} />
              {p.label}
            </span>
            <span className="text-sm font-extrabold text-ink tabular">
              {num(p.value)} <span className="text-xs font-semibold text-muted">{total ? `${Math.round((p.value / total) * 100)}%` : '0%'}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
