import { Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Segmented, Select, StatCard } from '../../components/common/ui'
import { downloadBlob } from '../../services/exportService'
import { useAdmin, useAdminData } from '../AdminContext'
import { BarsChart, bucket, C, Legend, LinesChart } from '../charts'
import { EVENT_LABEL, num } from '../format'
import { AdminHeader, ErrorBox, EventItem, LoadingBlocks, PagerRow, Panel } from '../ui'
import { DataTableToggle, GranularityPicker, SeriesTable, useGranularity } from './OverviewPage'

const RANGES = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '1 year' },
]

function exportActivityCSV(rows, unit) {
  const head = ['Period start', 'Active users' + (unit === 'day' ? '' : ' (avg per day)'), 'Weekly active', 'Monthly active', 'Changes made', 'New sign-ups', 'Deleted accounts']
  const lines = rows.map((r) => [r.date, r.dau, r.wau, r.mau, r.actions, r.registrations, r.deletions].join(','))
  downloadBlob(new Blob(['﻿' + [head.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }), `kharcha-activity-${unit}-${new Date().toISOString().slice(0, 10)}.csv`)
}

function EventLog() {
  const { api } = useAdmin()
  const [sp, setSp] = useSearchParams()
  const type = sp.get('type') || ''
  const page = Number(sp.get('page') || 1)
  const { data, error, reload } = useAdminData(() => api.events({ type, page, per_page: 25 }), [type, page])
  const set = (patch) => setSp(Object.fromEntries(Object.entries({ type, page: '1', ...patch }).filter(([, v]) => v && v !== '1')), { replace: true })
  return (
    <Panel
      title="Event log"
      subtitle="Every sign-in, account change and security event across all users"
      action={
        <Select aria-label="Event type" value={type} onChange={(e) => set({ type: e.target.value })} className="h-9 w-auto! max-w-[12rem] py-0 text-xs">
          <option value="">All events</option>
          {Object.entries(EVENT_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      }
    >
      {error && !data ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingBlocks rows={3} />
      ) : !data.items.length ? (
        <p className="py-8 text-center text-sm text-muted">No events of this type.</p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {data.items.map((e) => (
              <EventItem key={e.id} e={e} />
            ))}
          </ul>
          <div className="mt-3">
            <PagerRow page={data.page} pages={data.pages} total={data.total} perPage={data.perPage} onPage={(p) => set({ page: String(p) })} />
          </div>
        </>
      )}
    </Panel>
  )
}

export default function ActivityPage() {
  const { api } = useAdmin()
  const [days, setDays] = useState(30)
  const [unit, setUnit] = useGranularity(days)
  const [showTable, setShowTable] = useState(false)
  const { data, error, reload } = useAdminData(() => api.overview({ days }), [days])
  const rows = useMemo(() => {
    if (!data) return []
    return bucket(data.series, unit, { sum: ['activeUsers', 'actions', 'registrations', 'deletions'], level: ['wau', 'mau'] }).map((b) => ({
      ...b,
      dau: unit === 'day' ? b.activeUsers : Math.round((b.activeUsers / b.days) * 10) / 10,
    }))
  }, [data, unit])

  if (error && !data) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <LoadingBlocks rows={4} />
  const t = data.totals
  const avgDau = data.series.length ? data.series.reduce((a, d) => a + d.activeUsers, 0) / data.series.length : 0
  const totalActions = data.series.reduce((a, d) => a + d.actions, 0)
  const lineSeries = [
    { key: 'dau', label: unit === 'day' ? 'Daily active' : 'Avg daily active', color: C.blue },
    { key: 'wau', label: 'Weekly active', color: C.orange },
    { key: 'mau', label: 'Monthly active', color: C.aqua },
  ]

  return (
    <div className="flex flex-col gap-5">
      <AdminHeader
        title="Activity"
        description="How many people use Kharcha, and how much"
        actions={
          <>
            <Segmented size="sm" ariaLabel="Date range" value={days} onChange={setDays} options={RANGES} />
            <Button variant="secondary" size="sm" icon={Download} onClick={() => exportActivityCSV(rows, unit)}>
              CSV
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={0} label="Active today" value={num(t.dau)} hint={`${t.stickiness}% of monthly users`} />
        <StatCard index={1} label="Active this week" value={num(t.wau)} hint="last 7 days" />
        <StatCard index={2} label="Active this month" value={num(t.mau)} hint="last 30 days" />
        <StatCard index={3} label="Avg daily active" value={avgDau.toFixed(1)} hint={`${num(totalActions)} changes in ${days} days`} />
      </div>

      <Panel title="Active users over time" action={<DataTableToggle show={showTable} onToggle={() => setShowTable((v) => !v)} />}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Legend data={rows} series={lineSeries} />
          <GranularityPicker value={unit} onChange={setUnit} days={days} />
        </div>
        {showTable ? (
          <SeriesTable
            rows={rows}
            columns={[
              { key: 'dau', label: unit === 'day' ? 'Daily' : 'Avg daily' },
              { key: 'wau', label: 'Weekly' },
              { key: 'mau', label: 'Monthly' },
              { key: 'actions', label: 'Changes' },
              { key: 'registrations', label: 'Sign-ups' },
            ]}
          />
        ) : (
          <LinesChart data={rows} series={lineSeries} height={280} />
        )}
      </Panel>

      <Panel title="Changes made per period" subtitle="Expenses, debts, settlements and other edits saved by all users">
        <BarsChart data={rows} series={[{ key: 'actions', label: 'Changes made', color: C.blue }]} height={220} />
      </Panel>

      <EventLog />
    </div>
  )
}
