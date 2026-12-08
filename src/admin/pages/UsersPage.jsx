import { Download, FileSpreadsheet, FileText, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button, Card, cx, Input, Select } from '../../components/common/ui'
import { useAdmin, useAdminData } from '../AdminContext'
import { downloadUsersCSV, downloadUsersExcel } from '../exportUsers'
import { ago, fmtDate, fmtDateTime, num } from '../format'
import { AdminHeader, Avatar, ErrorBox, LoadingBlocks, PagerRow, RoleBadge, StateBadge } from '../ui'

const DEFAULTS = { q: '', status: 'all', role: 'all', from: '', to: '', sort: 'created', dir: 'desc', page: '1', per_page: '20', inactive_days: '' }
const SORTS = [
  ['created:desc', 'Newest first'],
  ['created:asc', 'Oldest first'],
  ['last_active:desc', 'Recently active'],
  ['last_active:asc', 'Longest inactive'],
  ['activity:desc', 'Most active (30 days)'],
  ['expenses:desc', 'Most expenses'],
  ['name:asc', 'Name A–Z'],
]

function ExportMenu({ params }) {
  const { api } = useAdmin()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  const run = async (kind) => {
    setOpen(false)
    setBusy(true)
    try {
      // eslint-disable-next-line no-unused-vars
      const { page, per_page, ...filters } = params
      const res = await api.exportUsers(filters)
      if (!res.items.length) return toast.message('No users match these filters.')
      if (kind === 'csv') downloadUsersCSV(res.items)
      else await downloadUsersExcel(res.items, { filters, inactiveDays: res.inactiveDays })
      toast.success(`Exported ${res.items.length} user${res.items.length === 1 ? '' : 's'}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="relative" ref={ref}>
      <Button variant="secondary" icon={Download} loading={busy} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        Export
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-52 rounded-xl border border-line bg-surface p-1 shadow-pop">
          <button
            type="button"
            role="menuitem"
            onClick={() => run('excel')}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-ink hover:bg-surface-2"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#15803d]" /> Excel (.xlsx)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => run('csv')}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-ink hover:bg-surface-2"
          >
            <FileText className="h-4 w-4 text-muted" /> CSV
          </button>
          <p className="px-3 pt-1 pb-2 text-[11px] text-muted">Exports every user matching the filters. Logged in the audit log.</p>
        </div>
      )}
    </div>
  )
}

export default function UsersPage() {
  const { api, can, info } = useAdmin()
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const params = { ...DEFAULTS, inactive_days: String(info?.inactiveDays || 30), ...Object.fromEntries(sp.entries()) }
  const set = (patch, resetPage = true) => {
    const next = { ...params, ...patch, ...(resetPage ? { page: '1' } : {}) }
    setSp(Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== '' && v !== DEFAULTS[k])), { replace: true })
  }
  const [q, setQ] = useState(params.q)
  const [showFilters, setShowFilters] = useState(false)
  // Debounced search box.
  useEffect(() => {
    if (q === params.q) return
    const t = setTimeout(() => set({ q }), 300)
    return () => clearTimeout(t)
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const key = JSON.stringify(params)
  const { data, loading, error, reload } = useAdminData(() => api.users(params), [key])
  const activeFilters = ['status', 'role', 'from', 'to'].filter((k) => params[k] !== DEFAULTS[k]).length

  return (
    <div className="flex flex-col gap-4">
      <AdminHeader
        title="Users"
        description={data ? `${num(data.total)} account${data.total === 1 ? '' : 's'} match` : 'Everyone registered on Kharcha'}
        actions={can('export') && <ExportMenu params={params} />}
      />

      <Card className="flex flex-col gap-3 p-3 sm:p-4">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input aria-label="Search users" placeholder="Search name or username" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                className="absolute top-1/2 right-2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-surface-2"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button variant="secondary" icon={SlidersHorizontal} onClick={() => setShowFilters((v) => !v)} className="md:hidden" aria-expanded={showFilters}>
            {activeFilters ? `Filters (${activeFilters})` : 'Filters'}
          </Button>
        </div>
        <div className={cx('grid grid-cols-2 gap-2 md:grid md:grid-cols-6', showFilters ? 'grid' : 'hidden')}>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted">
            Status
            <Select value={params.status} onChange={(e) => set({ status: e.target.value })}>
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="disabled">Disabled</option>
              <option value="temp_password">Temporary password</option>
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted">
            Role
            <Select value={params.role} onChange={(e) => set({ role: e.target.value })}>
              <option value="all">All roles</option>
              <option value="user">User</option>
              <option value="staff">Any staff role</option>
              <option value="support">Support</option>
              <option value="admin">Admin</option>
              <option value="owner">Owner</option>
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted">
            Registered from
            <Input type="date" value={params.from} max={params.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted">
            Registered to
            <Input type="date" value={params.to} min={params.from || undefined} onChange={(e) => set({ to: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted">
            Inactive after
            <Select value={params.inactive_days} onChange={(e) => set({ inactive_days: e.target.value })}>
              {[7, 14, 30, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted">
            Sort
            <Select
              value={`${params.sort}:${params.dir}`}
              onChange={(e) => {
                const [sort, dir] = e.target.value.split(':')
                set({ sort, dir })
              }}
            >
              {SORTS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {activeFilters > 0 && (
          <button type="button" onClick={() => setSp({}, { replace: true }) || setQ('')} className="tap-link self-start text-xs font-semibold text-brand">
            Clear all filters
          </button>
        )}
      </Card>

      {error && !data ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingBlocks rows={5} />
      ) : !data.items.length ? (
        <Card className="p-8 text-center text-sm text-muted">No users match these filters.</Card>
      ) : (
        <div className={cx('flex flex-col gap-3 transition-opacity', loading && 'opacity-60')}>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface-2/60 text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Registered</th>
                  <th className="px-3 py-3 font-semibold">Last active</th>
                  <th className="px-3 py-3 text-right font-semibold">Active days (30d)</th>
                  <th className="px-3 py-3 text-right font-semibold">Actions (30d)</th>
                  <th className="px-3 py-3 text-right font-semibold">Expenses</th>
                  <th className="px-4 py-3 text-right font-semibold">Feedback</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id} onClick={() => navigate(`/admin-panel/users/${u.id}`)} className="cursor-pointer border-b border-line last:border-0 hover:bg-surface-2/50">
                    <td className="px-4 py-3">
                      <Link to={`/admin-panel/users/${u.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3">
                        <Avatar name={u.name} size="sm" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-semibold text-ink">
                            {u.name} <RoleBadge role={u.role} />
                          </span>
                          <span className="text-xs text-muted">@{u.username}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <StateBadge state={u.state} />
                      {u.mustChangePassword && <span className="ml-1 text-[11px] text-owed">temp pw</span>}
                    </td>
                    <td className="px-3 py-3 text-ink-2" title={fmtDateTime(u.createdAt)}>
                      {fmtDate(u.createdAt)}
                    </td>
                    <td className="px-3 py-3 text-ink-2" title={fmtDateTime(u.lastActiveAt)}>
                      {ago(u.lastActiveAt)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-ink tabular">{u.daysActive30}</td>
                    <td className="px-3 py-3 text-right text-ink-2 tabular">{num(u.actions30)}</td>
                    <td className="px-3 py-3 text-right text-ink-2 tabular">{num(u.expenseCount)}</td>
                    <td className="px-4 py-3 text-right text-ink-2 tabular">{num(u.feedbackCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Phone / tablet cards */}
          <ul className="flex flex-col gap-2 lg:hidden">
            {data.items.map((u) => (
              <li key={u.id}>
                <Link to={`/admin-panel/users/${u.id}`} className="block rounded-2xl border border-line bg-surface p-3.5 shadow-card transition active:scale-[0.99]">
                  <div className="flex items-start gap-3">
                    <Avatar name={u.name} />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink">
                        <span className="truncate">{u.name}</span> <RoleBadge role={u.role} />
                      </p>
                      <p className="truncate text-xs text-muted">@{u.username}</p>
                    </div>
                    <StateBadge state={u.state} />
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <dt className="text-muted">Joined</dt>
                      <dd className="font-semibold text-ink">{fmtDate(u.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Last active</dt>
                      <dd className="font-semibold text-ink">{ago(u.lastActiveAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">30 days</dt>
                      <dd className="font-semibold text-ink">
                        {u.daysActive30}d · {num(u.actions30)} actions
                      </dd>
                    </div>
                  </dl>
                </Link>
              </li>
            ))}
          </ul>

          <PagerRow page={data.page} pages={data.pages} total={data.total} perPage={data.perPage} onPage={(p) => set({ page: String(p) }, false)}>
            <Select aria-label="Rows per page" value={params.per_page} onChange={(e) => set({ per_page: e.target.value })} className="h-9 w-auto! py-0 text-xs">
              {[10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </Select>
          </PagerRow>
        </div>
      )}
    </div>
  )
}
