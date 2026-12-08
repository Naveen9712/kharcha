import { ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../../components/common/ui'
import { useAdmin, useAdminData } from '../AdminContext'
import { ago } from '../format'
import { AdminHeader, ErrorBox, LoadingBlocks, Panel, RoleBadge, UserLink } from '../ui'

const ROLES = [
  ['Support', 'support', 'Sees the overview, users, activity and deleted-account stats; answers feedback. Cannot change accounts.'],
  ['Admin', 'admin', 'Everything Support can, plus: disable/enable, log out, unlock, reset passwords, delete accounts, export users, audit log, system.'],
  ['Owner', 'owner', 'Everything Admin can, plus: give or remove roles. Usernames in config.php → admin_usernames are always owners.'],
]

export default function TeamPage() {
  const { api, can } = useAdmin()
  const { data, error, reload } = useAdminData(() => api.users({ role: 'staff', per_page: 100, sort: 'name', dir: 'asc' }), [])
  return (
    <div className="flex flex-col gap-4">
      <AdminHeader title="Team & roles" description="Who can open this panel, and what each role may do" />
      <div className="grid gap-3 md:grid-cols-3">
        {ROLES.map(([label, key, text]) => (
          <Card key={key} className="p-4">
            <p className="flex items-center gap-2 text-sm font-bold text-ink">
              <ShieldCheck className="h-4 w-4 text-brand" /> {label}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">{text}</p>
          </Card>
        ))}
      </div>
      <Panel title="Staff accounts" subtitle={can('manageRoles') ? 'To add someone, open their account under Users and pick a role.' : 'Only owners can change roles.'}>
        {error && !data ? (
          <ErrorBox error={error} onRetry={reload} />
        ) : !data ? (
          <LoadingBlocks rows={2} />
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2.5">
                <UserLink id={u.id} name={u.name} username={u.username} />
                <div className="shrink-0 text-right">
                  <RoleBadge role={u.role} />
                  <p className="mt-1 text-[11px] text-muted">active {ago(u.lastActiveAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Link to="/admin-panel/users" className="mt-3 block rounded-lg bg-surface-2 px-3 py-2 text-center text-xs font-semibold text-ink-2 hover:text-ink">
          Find a user to promote →
        </Link>
      </Panel>
    </div>
  )
}
