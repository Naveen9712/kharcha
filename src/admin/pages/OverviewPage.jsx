import { Activity, MessageSquareHeart, RefreshCw, UserCheck, UserMinus, UserPlus, Users, UserX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Segmented, Select, StatCard } from '../../components/common/ui'
import { useAdmin, useAdminData } from '../AdminContext'
import { AreaTrend, BarsChart, bucket, C, Legend, LinesChart, ShareBar } from '../charts'
import { ago, fmtDay, num, pct } from '../format'
import { AdminHeader, ErrorBox, EventItem, LoadingBlocks, Panel, StateBadge, UserLink } from '../ui'

const RANGES = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '1 year' },
]

export function useGranularity(days) {
  const [choice, setChoice] = useState(null)
  const auto = days > 120 ? 'month' : days > 45 ? 'week' : 'day'
  return [choice || auto, setChoice]
}

export function GranularityPicker({ value, onChange, days }) {
  const options = [{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, ...(days >= 60 ? [{ value: 'month', label: 'Monthly' }] : [])]
  return <Segmented size="sm" ariaLabel="Group by" value={value} onChange={onChange} options={options} />
}

export function DataTableToggle({ show, onToggle }) {
  return (
    <button type="button" onClick={onToggle} className="tap-link text-xs font-semibold text-brand">
      {show ? 'Show chart' : 'Show table'}
    </button>
  )
}

export function SeriesTable({ rows, columns }) {
  return (
    <div className="max-h-72 overflow-auto rounded-xl border border-line">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-surface-2 text-muted">
          <tr>
            <th className="px-3 py-2 font-semibold">Period</th>
            {columns.map((c) => (
              <th key={c.key} className="px-3 py-2 text-right font-semibold">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.date} className="border-t border-line">
              <td className="px-3 py-1.5 text-ink-2">{r.label}</td>
              {columns.map((c) => (
                <td key={c.key} className="px-3 py-1.5 text-right font-semibold text-ink tabular">
                  {num(r[c.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function OverviewPage() {
  const { api, info } = useAdmin()
  const [days, setDays] = useState(30)
  const [inactiveDays, setInactiveDays] = useState(info?.inactiveDays || 30)
  const [growthView, setGrowthView] = useState('total')
  const [unit, setUnit] = useGranularity(days)
  const [table, setTable] = useState({ growth: false, active: false })
  const { data, loading, error, reload } = useAdminData(() => api.overview({ days, inactive_days: inactiveDays }), [days, inactiveDays])

  const series = useMemo(() => (data ? bucket(data.series, unit, { sum: ['registrations', 'deletions', 'actions'], level: ['totalUsers', 'wau', 'mau'] }) : []), [data, unit])
  // Active users per bucket: daily = DAU; for week/month buckets show the average DAU.
  const activeSeries = useMemo(() => {
    if (!data) return []
    const daily = data.series
    return bucket(daily, unit, { sum: ['activeUsers', 'actions'], level: ['wau', 'mau'] }).map((b) => ({ ...b, dau: unit === 'day' ? b.activeUsers : Math.round((b.activeUsers / b.days) * 10) / 10 }))
  }, [data, unit])

  if (error && !data) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <LoadingBlocks rows={4} />
  const t = data.totals
  const rangeLabel = RANGES.find((r) => r.value === days)?.label

  return (
    <div className="flex flex-col gap-5">
      <AdminHeader
        title="Overview"
        description={`Live numbers from the database · ${fmtDay(data.range.from)} – ${fmtDay(data.range.to)}`}
        actions={
          <>
            <Segmented size="sm" ariaLabel="Date range" value={days} onChange={setDays} options={RANGES} />
            <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={reload} aria-label="Refresh">
              Refresh
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard index={0} label="Total users" value={num(t.users)} icon={Users} hint={`+${num(t.newInRange)} in ${rangeLabel}`} />
        <StatCard index={1} label="Active users" value={num(t.active)} icon={UserCheck} accent="success" hint={`${pct(t.active, t.users)} · last ${data.range.inactiveDays}d`} />
        <StatCard index={2} label="Inactive users" value={num(t.inactive)} icon={UserX} accent="neutral" hint={`No activity in ${data.range.inactiveDays}+ days`} />
        <StatCard index={3} label="Active today" value={num(t.dau)} icon={Activity} accent="brand" hint={`WAU ${num(t.wau)} · MAU ${num(t.mau)}`} />
        <StatCard index={4} label="New registrations" value={num(t.newInRange)} icon={UserPlus} accent="owed" hint={`${num(t.newToday)} today`} />
        <StatCard index={5} label="Deleted accounts" value={num(t.deletedInRange)} icon={UserMinus} accent="danger" hint={`${num(t.deleted)} all time`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="User growth"
          subtitle={growthView === 'total' ? 'Accounts that existed at the end of each period' : 'New sign-ups per period'}
          action={<DataTableToggle show={table.growth} onToggle={() => setTable((s) => ({ ...s, growth: !s.growth }))} />}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Segmented
              size="sm"
              ariaLabel="Growth view"
              value={growthView}
              onChange={setGrowthView}
              options={[
                { value: 'total', label: 'Total users' },
                { value: 'new', label: 'New sign-ups' },
              ]}
            />
            <GranularityPicker value={unit} onChange={setUnit} days={days} />
          </div>
          {table.growth ? (
            <SeriesTable
              rows={series}
              columns={[
                { key: 'totalUsers', label: 'Total users' },
                { key: 'registrations', label: 'New' },
                { key: 'deletions', label: 'Deleted' },
              ]}
            />
          ) : growthView === 'total' ? (
            <AreaTrend data={series} dataKey="totalUsers" label="Total users" color={C.blue} />
          ) : (
            <BarsChart data={series} series={[{ key: 'registrations', label: 'New sign-ups', color: C.blue }]} />
          )}
        </Panel>

        <Panel
          title="Active users"
          subtitle={unit === 'day' ? 'Daily, weekly (7-day) and monthly (30-day) active users' : 'Average daily active users per period, with 7- and 30-day active users'}
          action={<DataTableToggle show={table.active} onToggle={() => setTable((s) => ({ ...s, active: !s.active }))} />}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Legend
              data={activeSeries}
              series={[
                { key: 'dau', label: unit === 'day' ? 'Daily' : 'Avg daily', color: C.blue },
                { key: 'wau', label: 'Weekly', color: C.orange },
                { key: 'mau', label: 'Monthly', color: C.aqua },
              ]}
            />
            <GranularityPicker value={unit} onChange={setUnit} days={days} />
          </div>
          {table.active ? (
            <SeriesTable
              rows={activeSeries}
              columns={[
                { key: 'dau', label: unit === 'day' ? 'Daily' : 'Avg daily' },
                { key: 'wau', label: 'Weekly' },
                { key: 'mau', label: 'Monthly' },
                { key: 'actions', label: 'Actions' },
              ]}
            />
          ) : (
            <LinesChart
              data={activeSeries}
              series={[
                { key: 'dau', label: unit === 'day' ? 'Daily' : 'Avg daily', color: C.blue },
                { key: 'wau', label: 'Weekly', color: C.orange },
                { key: 'mau', label: 'Monthly', color: C.aqua },
              ]}
            />
          )}
          <p className="mt-2 text-xs text-muted">
            Stickiness (today ÷ monthly): <span className="font-bold text-ink">{t.stickiness}%</span>
          </p>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Account status"
          subtitle={`Active = used the app in the last ${data.range.inactiveDays} days`}
          className="lg:col-span-2"
          action={
            <Select aria-label="Inactive after" value={inactiveDays} onChange={(e) => setInactiveDays(Number(e.target.value))} className="h-9 w-auto! py-0 text-xs">
              {[7, 14, 30, 60, 90].map((d) => (
                <option key={d} value={d}>
                  Inactive after {d} days
                </option>
              ))}
            </Select>
          }
        >
          <ShareBar
            total={t.users}
            parts={[
              { label: 'Active', value: t.active, color: C.blue },
              { label: 'Inactive', value: t.inactive, color: C.gray },
              { label: 'Disabled', value: t.disabled, color: C.orange },
            ]}
          />
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <Link to={`/admin-panel/users?status=inactive&inactive_days=${inactiveDays}`} className="rounded-lg bg-surface-2 px-3 py-2 font-semibold text-ink-2 hover:text-ink">
              View inactive users →
            </Link>
            <Link to="/admin-panel/users?status=disabled" className="rounded-lg bg-surface-2 px-3 py-2 font-semibold text-ink-2 hover:text-ink">
              View disabled →
            </Link>
            {t.tempPasswords > 0 && (
              <Link to="/admin-panel/users?status=temp_password" className="rounded-lg bg-owed-soft px-3 py-2 font-semibold text-owed">
                {t.tempPasswords} waiting to change a temporary password →
              </Link>
            )}
          </div>
        </Panel>
        <Panel title="Feedback" subtitle="From the in-app feedback form" action={<MessageSquareHeart className="h-4 w-4 text-muted" />}>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ['New', data.feedback.new, 'text-danger'],
              ['In review', data.feedback.in_review, 'text-owed'],
              ['Resolved', data.feedback.resolved, 'text-success'],
            ].map(([l, v, c]) => (
              <div key={l} className="rounded-xl bg-surface-2/60 px-2 py-3">
                <dd className={`text-xl font-extrabold tabular ${c}`}>{num(v)}</dd>
                <dt className="text-[11px] font-semibold text-muted">{l}</dt>
              </div>
            ))}
          </dl>
          <Link to="/admin-panel/feedback" className="mt-3 block rounded-lg bg-surface-2 px-3 py-2 text-center text-xs font-semibold text-ink-2 hover:text-ink">
            Open feedback inbox →
          </Link>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Recent registrations"
          action={
            <Link to="/admin-panel/users?sort=created" className="tap-link text-xs font-semibold text-brand">
              All users →
            </Link>
          }
        >
          {data.recentRegistrations.length ? (
            <ul className="divide-y divide-line">
              {data.recentRegistrations.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 py-2.5">
                  <UserLink id={u.id} name={u.name} username={u.username} />
                  <div className="shrink-0 text-right">
                    <StateBadge state={u.state} />
                    <p className="mt-1 text-[11px] text-muted">joined {ago(u.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted">No users yet.</p>
          )}
        </Panel>
        <Panel
          title="Recent activity"
          subtitle="Sign-ins, account changes and security events"
          action={
            <Link to="/admin-panel/activity" className="tap-link text-xs font-semibold text-brand">
              Activity log →
            </Link>
          }
        >
          {data.recentEvents.length ? (
            <ul className="divide-y divide-line">
              {data.recentEvents.map((e) => (
                <EventItem key={e.id} e={e} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted">Nothing recorded yet.</p>
          )}
        </Panel>
      </div>
    </div>
  )
}
