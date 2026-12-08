import { UserMinus } from 'lucide-react'
import { format } from 'date-fns'
import { useMemo, useState } from 'react'
import { Badge, Card, StatCard } from '../../components/common/ui'
import { useAdmin, useAdminData } from '../AdminContext'
import { BarsChart, C, Legend } from '../charts'
import { ago, fmtDate, fmtDateTime, num } from '../format'
import { AdminHeader, ErrorBox, LoadingBlocks, PagerRow, Panel } from '../ui'

export default function DeletedPage() {
  const { api } = useAdmin()
  const [page, setPage] = useState(1)
  const { data, error, reload } = useAdminData(() => api.deleted({ page, per_page: 20 }), [page])
  const months = useMemo(() => {
    if (!data) return []
    // Always show the last 12 months, including months with no deletions.
    const out = []
    const now = new Date()
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = format(d, 'yyyy-MM')
      const m = data.months.find((x) => x.month === key) || { self: 0, admin: 0 }
      out.push({ date: key, label: format(d, 'MMM yy'), self: m.self, admin: m.admin })
    }
    return out
  }, [data])

  if (error && !data) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <LoadingBlocks rows={4} />
  const thisMonth = months[months.length - 1]
  const series = [
    { key: 'self', label: 'By the user', color: C.blue, bar: true },
    { key: 'admin', label: 'By an admin', color: C.orange, bar: true },
  ]
  return (
    <div className="flex flex-col gap-5">
      <AdminHeader title="Deleted accounts" description="Anonymous records: no names or usernames are kept after an account is deleted." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={0} label="Deleted (all time)" value={num(data.total)} icon={UserMinus} accent="danger" />
        <StatCard index={1} label="This month" value={num((thisMonth?.self || 0) + (thisMonth?.admin || 0))} />
        <StatCard index={2} label="By the user" value={num(data.bySelf)} hint="Settings → Delete account" />
        <StatCard index={3} label="By an admin" value={num(data.byAdmin)} />
      </div>
      <Panel title="Deletions per month" subtitle="Last 12 months">
        <div className="mb-3">
          <Legend series={series} />
        </div>
        <BarsChart data={months} series={series} height={220} />
      </Panel>

      <Panel title="Deletion records">
        {!data.items.length ? (
          <p className="py-8 text-center text-sm text-muted">No accounts have been deleted.</p>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {data.items.map((r) => (
                <li key={r.id}>
                  <Card className="grid grid-cols-2 gap-x-4 gap-y-2 p-3.5 text-xs sm:grid-cols-4 lg:grid-cols-6">
                    <div>
                      <p className="text-muted">Deleted</p>
                      <p className="font-semibold text-ink" title={fmtDateTime(r.deletedAt)}>
                        {fmtDate(r.deletedAt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted">By</p>
                      <Badge tone={r.deletedBy === 'self' ? 'brand' : 'owed'}>{r.deletedBy === 'self' ? 'User' : 'Admin'}</Badge>
                    </div>
                    <div>
                      <p className="text-muted">Registered</p>
                      <p className="font-semibold text-ink">{fmtDate(r.registeredAt)}</p>
                    </div>
                    <div>
                      <p className="text-muted">Account age</p>
                      <p className="font-semibold text-ink">{num(r.accountAgeDays)} days</p>
                    </div>
                    <div>
                      <p className="text-muted">Last active</p>
                      <p className="font-semibold text-ink">{r.lastActiveAt ? ago(r.lastActiveAt) : '—'}</p>
                    </div>
                    <div>
                      <p className="text-muted">Usage</p>
                      <p className="font-semibold text-ink">
                        {num(r.daysActive)} days · {num(r.expenseCount)} expenses
                      </p>
                    </div>
                    {r.reason && <p className="col-span-full rounded-lg bg-surface-2/70 px-2.5 py-1.5 text-ink-2">“{r.reason}”</p>}
                  </Card>
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <PagerRow page={data.page} pages={data.pages} total={data.total} perPage={data.perPage} onPage={setPage} />
            </div>
          </>
        )}
      </Panel>
    </div>
  )
}
