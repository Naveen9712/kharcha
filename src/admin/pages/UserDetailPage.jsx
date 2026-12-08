import { ArrowLeft, Ban, Check, Copy, KeyRound, LogOut, ShieldCheck, Trash2, Unlock, UserCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog, Modal } from '../../components/common/Modal'
import { Badge, Button, Field, Input, Select, Textarea } from '../../components/common/ui'
import { useAdmin, useAdminData } from '../AdminContext'
import { BarsChart, C } from '../charts'
import { ago, fmtDate, fmtDateTime, num, ROLE_LABEL } from '../format'
import { Avatar, ErrorBox, EventItem, KeyValue, LoadingBlocks, Panel, RoleBadge, StateBadge } from '../ui'
import { format, parseISO, subDays } from 'date-fns'

const FEEDBACK_STATUS = { new: 'Received', in_review: 'In review', resolved: 'Resolved' }

function ActivityBars({ daily }) {
  const data = useMemo(() => {
    const map = new Map(daily.map((d) => [d.date, d]))
    const out = []
    for (let i = 59; i >= 0; i--) {
      const date = format(subDays(new Date(), i), 'yyyy-MM-dd')
      const d = map.get(date)
      out.push({ date, label: format(parseISO(date), 'dd MMM'), actions: d?.actions || 0, visits: d?.visits || 0 })
    }
    return out
  }, [daily])
  return (
    <BarsChart
      data={data}
      height={200}
      series={[
        { key: 'actions', label: 'Changes made', color: C.blue },
        { key: 'visits', label: 'Visits', color: C.aqua },
      ]}
    />
  )
}

export default function UserDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { api, can, info } = useAdmin()
  const { data, error, reload, setData } = useAdminData(() => api.user(id), [id])
  const [dialog, setDialog] = useState(null) // 'disable' | 'reset' | 'delete' | 'logout'
  const [reason, setReason] = useState('')
  const [tempPw, setTempPw] = useState(null)
  const [copied, setCopied] = useState(false)
  const [eventsShown, setEventsShown] = useState(20)
  const [deleteForm, setDeleteForm] = useState({ confirm: '', reason: '' })
  const [busy, setBusy] = useState(false)

  if (error && !data) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <LoadingBlocks rows={4} />
  const { user: u, data: counts, activity } = data
  const self = u.username === info?.user?.username
  const manage = can('manageUsers') && !self && !u.roleFromConfig && rankOf(u.role) < rankOf(info?.role)
  const roles = can('manageRoles') && !self && !u.roleFromConfig

  const act = async (fn, okMsg) => {
    try {
      const res = await fn()
      if (res?.user) setData(res)
      else reload()
      if (okMsg) toast.success(okMsg)
      return res
    } catch (err) {
      toast.error(err.message)
      throw err
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link to="/admin-panel/users" className="tap-link flex items-center gap-1.5 self-start text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> All users
      </Link>

      <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:p-5">
        <Avatar name={u.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-extrabold text-ink">
            <span className="break-all">{u.name}</span>
            <RoleBadge role={u.role} />
          </h1>
          <p className="text-sm text-muted">@{u.username}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StateBadge state={u.state} />
            {u.mustChangePassword && <Badge tone="owed">Temporary password</Badge>}
            {u.loginLocked && <Badge tone="danger">Locked out (failed logins)</Badge>}
            {u.recoveryLocked && <Badge tone="danger">Recovery locked</Badge>}
            {u.roleFromConfig && <Badge tone="neutral">Owner via config.php</Badge>}
          </div>
          {u.status === 'disabled' && u.disabledReason && <p className="mt-2 text-xs text-danger">Disabled: {u.disabledReason}</p>}
        </div>
        {roles && (
          <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted sm:w-44">
            Role
            <Select value={u.role} onChange={(e) => act(() => api.setRole(u.id, e.target.value), `Role changed to ${ROLE_LABEL[e.target.value]}`).catch(() => {})}>
              {['user', 'support', 'admin', 'owner'].map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>

      {manage && (
        <div className="flex flex-wrap gap-2">
          {u.status === 'active' ? (
            <Button variant="secondary" icon={Ban} onClick={() => setDialog('disable')}>
              Disable
            </Button>
          ) : (
            <Button variant="secondary" icon={UserCheck} onClick={() => act(() => api.setStatus(u.id, 'active'), 'Account re-enabled')}>
              Enable
            </Button>
          )}
          <Button variant="secondary" icon={LogOut} onClick={() => setDialog('logout')}>
            Log out everywhere
          </Button>
          {(u.loginLocked || u.recoveryLocked) && (
            <Button variant="secondary" icon={Unlock} onClick={() => act(() => api.unlock(u.id), 'Lockout cleared')}>
              Unlock
            </Button>
          )}
          <Button variant="secondary" icon={KeyRound} onClick={() => setDialog('reset')}>
            Reset password
          </Button>
          <Button variant="secondary" icon={Trash2} className="text-danger" onClick={() => setDialog('delete')}>
            Delete account
          </Button>
        </div>
      )}
      {!manage && can('manageUsers') && (self || u.roleFromConfig || rankOf(u.role) >= rankOf(info?.role)) && (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
          <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
          {self ? 'This is your own account — manage it from Settings in the app.' : 'You can only manage accounts with a lower role than yours.'}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Account" className="lg:col-span-1">
          <dl className="grid grid-cols-2 gap-2">
            <KeyValue label="Registered" value={fmtDate(u.createdAt)} hint={ago(u.createdAt)} />
            <KeyValue label="Last active" value={u.lastActiveAt ? ago(u.lastActiveAt) : 'Never'} hint={fmtDateTime(u.lastActiveAt)} />
            <KeyValue label="Last login" value={u.lastLoginAt ? ago(u.lastLoginAt) : 'Never'} hint={fmtDateTime(u.lastLoginAt)} />
            <KeyValue label="Days active" value={num(activity.daysActive)} hint={activity.firstActiveDay ? `since ${fmtDate(activity.firstActiveDay)}` : 'no activity yet'} />
            <KeyValue label="Changes made" value={num(activity.actions)} hint="all time" />
            <KeyValue label="Visits" value={num(activity.visits)} hint="all time" />
          </dl>
        </Panel>
        <Panel title="Data in the account" subtitle="Counts only — amounts and descriptions stay private" className="lg:col-span-2">
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <KeyValue label="Expenses" value={num(counts.expenses)} hint={counts.lastExpenseAddedAt ? `last added ${ago(counts.lastExpenseAddedAt)}` : 'none yet'} />
            <KeyValue label="Categories" value={num(counts.categories)} />
            <KeyValue label="People" value={num(counts.people)} />
            <KeyValue label="Debts" value={num(counts.debts)} />
            <KeyValue label="Recurring" value={num(counts.recurring)} />
            <KeyValue label="Feedback sent" value={num(counts.feedback)} />
          </dl>
        </Panel>
      </div>

      <Panel title="Activity — last 60 days" subtitle="Changes = anything added, edited or deleted; visits = app opens (counted at most every 5 minutes)">
        <ActivityBars daily={activity.daily} />
        <ul className="mt-2 flex flex-wrap gap-4 text-xs text-ink-2">
          <li className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: C.blue }} /> Changes made
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: C.aqua }} /> Visits
          </li>
        </ul>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Activity history" subtitle="Account and security events (kept 180 days)">
          {data.events.length ? (
            <>
              <ul className="divide-y divide-line">
                {data.events.slice(0, eventsShown).map((e) => (
                  <EventItem key={e.id} e={e} showUser={false} />
                ))}
              </ul>
              {data.events.length > eventsShown && (
                <Button variant="ghost" size="sm" className="mt-2 w-full justify-center" onClick={() => setEventsShown((n) => n + 30)}>
                  Show more
                </Button>
              )}
            </>
          ) : (
            <p className="py-6 text-center text-sm text-muted">No events recorded.</p>
          )}
        </Panel>
        <Panel
          title="Feedback from this user"
          action={
            data.feedback.length > 0 && (
              <Link to={`/admin-panel/feedback?user=${u.id}`} className="tap-link text-xs font-semibold text-brand">
                Open in inbox →
              </Link>
            )
          }
        >
          {data.feedback.length ? (
            <ul className="divide-y divide-line">
              {data.feedback.map((f) => (
                <li key={f.id} className="py-2.5">
                  <p className="line-clamp-2 text-sm text-ink">{f.excerpt}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {FEEDBACK_STATUS[f.status]} · {f.category} · {ago(f.createdAt)}
                    {f.photos ? ` · ${f.photos} photo${f.photos === 1 ? '' : 's'}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted">No feedback from this user.</p>
          )}
        </Panel>
      </div>

      {/* ---- dialogs ---- */}
      <Modal
        open={dialog === 'disable'}
        onClose={() => setDialog(null)}
        title={`Disable @${u.username}?`}
        description="They are logged out immediately and cannot log in until you enable the account again. Their data is kept."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await act(() => api.setStatus(u.id, 'disabled', reason), 'Account disabled')
                  setDialog(null)
                  setReason('')
                } catch {
                  /* toast shown */
                } finally {
                  setBusy(false)
                }
              }}
            >
              Disable account
            </Button>
          </>
        }
      >
        <Field label="Reason (optional, visible to admins only)">
          <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Spam sign-up" />
        </Field>
      </Modal>

      <ConfirmDialog
        open={dialog === 'logout'}
        onClose={() => setDialog(null)}
        title={`Log @${u.username} out everywhere?`}
        message="Every device they're signed in on is logged out. They can log in again with their password."
        confirmLabel="Log out everywhere"
        tone="primary"
        onConfirm={() => act(() => api.logoutUser(u.id), 'User logged out on all devices')}
      />

      <ConfirmDialog
        open={dialog === 'reset'}
        onClose={() => setDialog(null)}
        title={`Reset @${u.username}'s password?`}
        message="A temporary password is created and shown to you once. Their current password stops working, they're logged out everywhere, and they must choose a new password when they log in. Use this only when the person contacted you and you've confirmed who they are."
        confirmLabel="Create temporary password"
        tone="primary"
        onConfirm={async () => {
          const res = await act(() => api.resetPassword(u.id))
          setTempPw(res.temporaryPassword)
          setCopied(false)
        }}
      />

      <Modal
        open={!!tempPw}
        onClose={() => setTempPw(null)}
        title="Temporary password"
        description="Shown only once. Share it with the user privately (in person or by phone), never in a public chat."
        size="sm"
        footer={<Button onClick={() => setTempPw(null)}>Done</Button>}
      >
        <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 p-3">
          <code className="flex-1 font-mono text-lg font-bold tracking-wider text-ink select-all" data-testid="temp-password">
            {tempPw}
          </code>
          <Button
            variant="secondary"
            size="sm"
            icon={copied ? Check : Copy}
            onClick={() => {
              navigator.clipboard?.writeText(tempPw).then(
                () => setCopied(true),
                () => toast.error('Copy failed — select the text instead'),
              )
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </Modal>

      <Modal
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        title={`Delete @${u.username} permanently?`}
        description="Their account and every expense, person, debt, recurring item, setting, feedback and photo are deleted. This cannot be undone. An anonymous record (dates, reason, counts) is kept in Deleted accounts."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={deleteForm.confirm !== u.username}
              onClick={async () => {
                setBusy(true)
                try {
                  await api.deleteUser(u.id, deleteForm.confirm, deleteForm.reason)
                  toast.success('Account deleted')
                  navigate('/admin-panel/users', { replace: true })
                } catch (err) {
                  toast.error(err.message)
                  setBusy(false)
                }
              }}
            >
              Delete forever
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Reason (optional, kept with the anonymous record)">
            <Textarea
              rows={2}
              maxLength={500}
              value={deleteForm.reason}
              onChange={(e) => setDeleteForm({ ...deleteForm, reason: e.target.value })}
              placeholder="e.g. User asked us to delete their account"
            />
          </Field>
          <Field label={`Type ${u.username} to confirm`}>
            <Input value={deleteForm.confirm} autoCapitalize="none" autoComplete="off" onChange={(e) => setDeleteForm({ ...deleteForm, confirm: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </div>
  )
}

const rankOf = (r) => ({ user: 0, support: 1, admin: 2, owner: 3 })[r] ?? 0
