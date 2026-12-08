import { CheckCircle2, RefreshCw, XCircle } from 'lucide-react'
import { Button } from '../../components/common/ui'
import { useAdmin, useAdminData } from '../AdminContext'
import { bytes, num } from '../format'
import { AdminHeader, ErrorBox, KeyValue, LoadingBlocks, Panel } from '../ui'

export default function SystemPage() {
  const { api } = useAdmin()
  const { data, error, loading, reload } = useAdminData(() => api.system(), [])
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <LoadingBlocks rows={4} />
  const { php, database: db, storage, app, security, errors } = data
  return (
    <div className="flex flex-col gap-4">
      <AdminHeader
        title="System"
        description="Server health, storage and security at a glance"
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={reload}>
            Refresh
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Security (last 24 h / 7 days)">
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <KeyValue label="Failed logins (24 h)" value={num(security.failedLogins24h)} />
            <KeyValue label="Lockouts (7 days)" value={num(security.lockedAccounts7d)} />
            <KeyValue label="Active lockouts now" value={num(security.activeLockouts)} hint="users + networks" />
          </dl>
        </Panel>
        <Panel title="Errors" subtitle="From kharcha-app/storage/logs (details never reach users)">
          <dl className="grid grid-cols-2 gap-2">
            <KeyValue label="Today" value={num(errors.today)} />
            <KeyValue label="This month" value={num(errors.thisMonth)} />
          </dl>
          {errors.recent.length > 0 && (
            <pre className="mt-3 max-h-48 overflow-auto rounded-xl bg-surface-2 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-ink-2">{errors.recent.join('\n')}</pre>
          )}
        </Panel>
        <Panel title="Server">
          <dl className="grid grid-cols-2 gap-2">
            <KeyValue label="PHP" value={php.version} />
            <KeyValue label="Upload limit" value={`${php.postMaxSize} / ${php.uploadMaxFilesize}`} hint="post_max_size / upload_max" />
            <KeyValue label="Memory limit" value={php.memoryLimit} />
            <KeyValue label="Time zone" value={app.timezone} />
            <KeyValue label="Session mode" value={app.sessionMode} />
            <KeyValue label="Environment" value={app.env} />
          </dl>
          <ul className="mt-3 flex flex-wrap gap-2">
            {php.extensions.map((e) => (
              <li key={e.name} className="flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 text-xs font-semibold text-ink-2">
                {e.loaded ? <CheckCircle2 className="h-3.5 w-3.5 text-success" /> : <XCircle className="h-3.5 w-3.5 text-danger" />}
                {e.name}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Storage">
          <dl className="grid grid-cols-2 gap-2">
            <KeyValue label="Database size" value={bytes(db.sizeBytes)} hint={db.version} />
            <KeyValue label="Feedback photos" value={num(storage.feedbackPhotos)} hint={bytes(storage.feedbackBytes)} />
            <KeyValue label="Session files" value={num(storage.sessionFiles)} />
            <KeyValue label="Migrations" value={db.migrations.length} hint={db.migrations.join(', ')} />
          </dl>
        </Panel>
      </div>
      <Panel title="Database tables" subtitle="Row counts are MySQL estimates">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[22rem] text-left text-xs">
            <thead className="text-muted">
              <tr>
                <th className="py-2 font-semibold">Table</th>
                <th className="py-2 text-right font-semibold">Rows</th>
                <th className="py-2 text-right font-semibold">Size</th>
              </tr>
            </thead>
            <tbody>
              {db.tables.map((t) => (
                <tr key={t.name} className="border-t border-line">
                  <td className="py-1.5 font-mono text-ink-2">{t.name}</td>
                  <td className="py-1.5 text-right text-ink tabular">{num(t.rows)}</td>
                  <td className="py-1.5 text-right text-ink-2 tabular">{bytes(t.bytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
