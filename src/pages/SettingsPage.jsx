import { AlertTriangle, Database, Download, FileJson, FlaskConical, Monitor, Moon, Palette, ShieldCheck, Sun, Trash2, Upload, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { ExportMenu } from '../components/common/ExportMenu'
import { ConfirmDialog, Modal } from '../components/common/Modal'
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Segmented, Select } from '../components/common/ui'
import { APP_NAME, PAYMENT_METHODS, SCHEMA_VERSION } from '../constants'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { downloadJSON } from '../services/exportService'
import { transactionsDocument } from '../services/reportService'

function Section({ id, icon, title, subtitle, children }) {
  return (
    <Card id={id} className="scroll-mt-24">
      <CardHeader icon={icon} title={title} subtitle={subtitle} />
      <div className="p-5">{children}</div>
    </Card>
  )
}

function SecuritySection() {
  const { session, refresh } = useAuth()
  const { actions } = useData()
  const [form, setForm] = useState({ currentPassword: '', username: session?.username ?? 'admin', newPassword: '', confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault()
    setError('')
    if (form.newPassword && form.newPassword !== form.confirm) return setError('New passwords do not match.')
    setBusy(true)
    try {
      await actions.changeCredentials(form)
      await refresh()
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '', confirm: '' }))
      toast.success('Login details updated')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section id="security" icon={ShieldCheck} title="Login & security" subtitle="Local admin login for this browser">
      {session?.usingDefault && <p className="mb-4 rounded-xl bg-owed-soft px-3 py-2 text-xs font-semibold text-owed">You're still using the default admin / admin login.</p>}
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="Username">
          <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="username" />
        </Field>
        <Field label="Current password" required>
          <Input type="password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} autoComplete="current-password" />
        </Field>
        <Field label="New password" hint="Leave blank to keep the current password.">
          <Input type="password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password">
          <Input type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" />
        </Field>
        {error && <p className="text-sm font-medium text-danger sm:col-span-2">{error}</p>}
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          <p className="text-xs text-muted">This lock keeps casual users out of this browser. It isn't server-grade security — anyone with access to the device's browser storage can read the data.</p>
          <Button type="submit" loading={busy} disabled={!form.currentPassword}>
            Update login
          </Button>
        </div>
      </form>
    </Section>
  )
}

function ImportDialog({ result, onClose }) {
  const { actions, expenses } = useData()
  const [mode, setMode] = useState('merge')
  const [confirmReplace, setConfirmReplace] = useState(false)
  const run = async () => {
    const res = await actions.importBackup(result, mode)
    if (mode === 'merge') toast.message(`Added ${res.added.expenses} expenses, ${res.added.people} people, ${res.added.categories} categories, ${res.added.debts} debts${res.skipped.expenses ? ` · ${res.skipped.expenses} already existed` : ''}`)
    onClose()
  }
  return (
    <>
      <Modal
        open
        onClose={onClose}
        title="Import backup"
        description={result.exportedAt ? `Backup created ${new Date(result.exportedAt).toLocaleString('en-IN')}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant={mode === 'replace' ? 'danger' : 'primary'} onClick={() => (mode === 'replace' ? setConfirmReplace(true) : run())}>
              {mode === 'replace' ? 'Replace my data…' : 'Merge into my data'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
            {Object.entries(result.summary).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-surface-2 p-2">
                <p className="text-lg font-extrabold text-ink tabular">{v}</p>
                <p className="text-[11px] text-muted capitalize">{k}</p>
              </div>
            ))}
          </div>
          {result.warnings.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-xl bg-owed-soft p-3 text-xs text-owed">
              {result.warnings.map((w) => (
                <li key={w}>• {w}</li>
              ))}
            </ul>
          )}
          <Field label="How should this be imported?">
            <Segmented ariaLabel="Import mode" className="w-full" value={mode} onChange={setMode} options={[{ value: 'merge', label: 'Merge (safe)' }, { value: 'replace', label: 'Replace everything' }]} />
          </Field>
          <p className="text-xs text-muted">
            {mode === 'merge'
              ? 'Only records that don’t already exist are added. Categories and people with the same name are matched. Your current data is never overwritten. Imported recurring items start paused so nothing is generated twice.'
              : `All ${expenses.length} current expenses and every other record will be replaced by the backup. Your login is kept.`}
          </p>
        </div>
      </Modal>
      <ConfirmDialog open={confirmReplace} onClose={() => setConfirmReplace(false)} title="Replace all data?" message="This permanently replaces your current data with the backup. Consider downloading a backup of your current data first." confirmText="REPLACE" confirmLabel="Replace" onConfirm={run} />
    </>
  )
}

function DataSection() {
  const { actions, expenses, people, categories, debts, recurring, ctx } = useData()
  const fileRef = useRef(null)
  const [importResult, setImportResult] = useState(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [info, setInfo] = useState(null)
  useEffect(() => {
    actions.storageInfo().then(setInfo)
  }, [actions, expenses.length, people.length, categories.length])

  const exportJSON = async () => {
    const data = await actions.exportBackup()
    downloadJSON(data, `${APP_NAME}-backup-${new Date().toISOString().slice(0, 10)}.json`)
    toast.success('Backup downloaded', { description: `${data.data.expenses.length} expenses saved to a JSON file.` })
  }
  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 25 * 1024 * 1024) return toast.error('That file is too large to be a backup.')
    try {
      const json = JSON.parse(await file.text())
      const result = actions.validateBackup(json)
      if (!result.valid) return toast.error('This backup cannot be imported', { description: result.errors.join(' ') })
      setImportResult(result)
    } catch {
      toast.error('Could not read the file', { description: 'Make sure it is a JSON backup exported from this app.' })
    }
  }

  return (
    <Section id="data" icon={Database} title="Data, backup & export" subtitle="Everything is stored in this browser's LocalStorage">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Expenses', expenses.length],
          ['People', people.length],
          ['Categories', categories.length],
          ['Debts', debts.length],
          ['Recurring', recurring.length],
          ['Storage used', info?.bytes != null ? `${(info.bytes / 1024).toFixed(1)} KB` : '—'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="text-[11px] text-muted">{k}</p>
            <p className="text-sm font-extrabold text-ink tabular">{v}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-line p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            <FileJson className="h-4 w-4 text-brand" /> JSON backup
          </p>
          <p className="mt-1 text-xs text-muted">Full copy of your data. Use it to move to another browser or restore after clearing data. Login details are not included.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" icon={Download} onClick={exportJSON}>
              Export backup
            </Button>
            <Button size="sm" variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()}>
              Import backup
            </Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
          </div>
        </div>
        <div className="rounded-2xl border border-line p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            <Download className="h-4 w-4 text-brand" /> All transactions
          </p>
          <p className="mt-1 text-xs text-muted">Download every transaction as Excel or a printable PDF. Reports for a day, week, month or year are on the Summary and Report pages.</p>
          <div className="mt-3">
            <ExportMenu size="sm" label="Export all transactions" disabled={!expenses.length} getDocument={() => transactionsDocument([...expenses].sort((a, b) => b.date.localeCompare(a.date)), ctx, { title: 'All transactions', filename: `${APP_NAME}-transactions-all` })} />
          </div>
        </div>
      </div>

      {!expenses.length && (
        <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-dashed border-line-strong p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-sm font-bold text-ink">
              <FlaskConical className="h-4 w-4 text-owed" /> Try with sample data
            </p>
            <p className="mt-1 text-xs text-muted">Loads ~8 months of realistic demo expenses, people, a debt and a recurring split so you can explore. Use “Clear all data” to remove it.</p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => actions.loadSampleData()}>
            Load sample data
          </Button>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger-soft/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-danger">
            <AlertTriangle className="h-4 w-4" /> Clear all data
          </p>
          <p className="mt-1 text-xs text-muted">Permanently deletes every expense, person, debt, recurring item and custom category from this browser. Your login is kept.</p>
        </div>
        <Button size="sm" variant="danger" icon={Trash2} onClick={() => setConfirmClear(true)}>
          Clear all data
        </Button>
      </div>
      <p className="mt-3 text-[11px] text-muted">
        Schema v{info?.schemaVersion ?? SCHEMA_VERSION}
        {info?.createdAt && ` · data created ${new Date(info.createdAt).toLocaleDateString('en-IN')}`} · next transaction #{String(info?.nextSerial ?? 1).padStart(4, '0')}
      </p>

      {importResult && <ImportDialog result={importResult} onClose={() => setImportResult(null)} />}
      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear all data?"
        message={`This deletes ${expenses.length} expenses, ${people.length} people, ${debts.length} debts and ${recurring.length} recurring items. It cannot be undone — export a backup first if you might need it.`}
        confirmText="DELETE"
        confirmLabel="Delete everything"
        onConfirm={() => actions.clearAllData()}
      />
    </Section>
  )
}

export default function SettingsPage() {
  const { settings, actions } = useData()
  const { hash } = useLocation()
  const [name, setName] = useState(settings.displayName)
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
  }, [hash])

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader title="Settings" description="Preferences are saved automatically and persist after refresh." />

      <Section icon={UserRound} title="Profile">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Display name" className="flex-1">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </Field>
          <Button variant="secondary" disabled={!name.trim() || name === settings.displayName} onClick={() => actions.updateSettings({ displayName: name.trim() }).then(() => toast.success('Name updated'))}>
            Save name
          </Button>
        </div>
      </Section>

      <Section icon={Palette} title="Appearance & defaults">
        <div className="flex flex-col gap-5">
          <Field label="Theme">
            <Segmented
              ariaLabel="Theme"
              value={settings.theme}
              onChange={(theme) => actions.updateSettings({ theme })}
              options={[
                { value: 'light', label: 'Light', icon: Sun },
                { value: 'dark', label: 'Dark', icon: Moon },
                { value: 'system', label: 'System', icon: Monitor },
              ]}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Default payment method" hint="Pre-selected when adding an expense.">
              <Select value={settings.defaultPaymentMethod} onChange={(e) => actions.updateSettings({ defaultPaymentMethod: e.target.value })}>
                {PAYMENT_METHODS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Rows per page" hint="Default page size for transaction tables.">
              <Select value={settings.pageSize} onChange={(e) => actions.updateSettings({ pageSize: Number(e.target.value) })}>
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <p className="text-xs text-muted">
            Currency: <Badge tone="neutral">₹ INR · Indian number format</Badge> · Weeks start on Monday.
          </p>
        </div>
      </Section>

      <SecuritySection />
      <DataSection />
    </div>
  )
}
