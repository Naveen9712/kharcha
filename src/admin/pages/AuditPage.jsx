import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Select } from '../../components/common/ui'
import { useAdmin, useAdminData } from '../AdminContext'
import { ago, AUDIT_LABEL, fmtDateTime, ROLE_LABEL } from '../format'
import { AdminHeader, Avatar, ErrorBox, LoadingBlocks, PagerRow, Panel } from '../ui'

function details(a) {
  const d = a.details || {}
  if (a.action === 'role_changed') return `${ROLE_LABEL[d.from] || d.from} → ${ROLE_LABEL[d.to] || d.to}`
  if (a.action === 'users_exported') return `${d.rows} rows`
  if (a.action === 'feedback_updated') return `${d.status?.replace('_', ' ')}${d.replied ? ' · replied' : ''}`
  if (d.reason) return `Reason: ${d.reason}`
  return ''
}

export default function AuditPage() {
  const { api } = useAdmin()
  const [action, setAction] = useState('')
  const [page, setPage] = useState(1)
  const { data, error, reload } = useAdminData(() => api.audit({ action, page, per_page: 30 }), [action, page])
  return (
    <div className="flex flex-col gap-4">
      <AdminHeader title="Audit log" description="Every action taken in the admin panel, newest first. It cannot be edited from the panel." />
      <Panel
        title="Admin actions"
        action={
          <Select
            aria-label="Action"
            value={action}
            onChange={(e) => {
              setAction(e.target.value)
              setPage(1)
            }}
            className="h-9 w-auto! py-0 text-xs"
          >
            <option value="">All actions</option>
            {Object.entries(AUDIT_LABEL).map(([k, v]) => (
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
          <p className="py-8 text-center text-sm text-muted">Nothing logged yet.</p>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {data.items.map((a) => (
                <li key={a.id} className="flex items-start gap-3 py-3">
                  <Avatar name={a.admin} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink">
                      <span className="font-semibold">@{a.admin}</span> <span className="text-ink-2">{(AUDIT_LABEL[a.action] || a.action).toLowerCase()}</span>{' '}
                      {a.target &&
                        (a.targetUserId && !a.target.includes('(deleted)') ? (
                          <Link to={`/admin-panel/users/${a.targetUserId}`} className="tap-link font-semibold hover:text-brand">
                            @{a.target}
                          </Link>
                        ) : (
                          <span className="font-semibold">{a.target}</span>
                        ))}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      <span title={fmtDateTime(a.at)}>{ago(a.at)}</span>
                      {details(a) ? ` · ${details(a)}` : ''}
                    </p>
                  </div>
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
