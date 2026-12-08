import { AlarmClock, AlertTriangle, BellRing, HardDrive, Database, Download, FileJson, FlaskConical, Monitor, Moon, Palette, ShieldCheck, Sun, Trash2, Upload, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { ExportMenu } from '../components/common/ExportMenu'
import { ConfirmDialog, Modal } from '../components/common/Modal'
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Segmented, Select, Toggle } from '../components/common/ui'
import { notificationPermission, notificationSupport, requestNotificationPermission, showNotification } from '../services/notificationService'
import { reminderSettings } from '../utils/calculations/reminders'
import { APP_NAME, PAYMENT_METHODS } from '../constants'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { downloadJSON } from '../services/exportService'
import { transactionsDocument } from '../services/reportService'
import { inspectLocalData, migrateLocalData, removeLocalData } from '../services/migration'
import { validatePasswordClient } from './LoginPage'

function Section({ id, icon, title, subtitle, children }) {
  return (
    <Card id={id} className="scroll-mt-24">
      <CardHeader icon={icon} title={title} subtitle={subtitle} />
      <div className="p-5">{children}</div>
    </Card>
  )
}

function RemindersSection() {
  const { settings, actions } = useData()
  const cfg = reminderSettings(settings)
  const [permission, setPermission] = useState(() => notificationPermission())
  const support = notificationSupport()
  const save = (patch) => actions.updateSettings({ reminders: { ...cfg, ...patch } })

  const enablePhone = async () => {
    const result = await requestNotificationPermission()
    setPermission(result)
    if (result === 'granted') {
      await save({ notifications: true })
      const ok = await showNotification('Notifications are on', { body: 'Kharcha will remind you about expenses and debts here.', tag: 'kharcha-test' })
      toast.success(ok ? 'Phone notifications turned on' : 'Turned on, but the test notification could not be shown')
    } else if (result === 'denied') {
      toast.error('Notifications are blocked for this site', { description: 'Allow them in your browser’s site settings, then try again.' })
    }
  }
  const test = async () => {
    const ok = await showNotification('Test reminder', { body: 'This is how Kharcha reminders will look.', tag: 'kharcha-test' })
    if (!ok) toast.error('Could not show a notification. Check that notifications are allowed for this site.')
  }

  return (
    <Section id="reminders" icon={AlarmClock} title="Reminders" subtitle="In-app reminders, with optional phone notifications">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-4">
          <Toggle
            checked={cfg.endOfDay.enabled}
            onChange={(enabled) => save({ endOfDay: { ...cfg.endOfDay, enabled } })}
            label="End-of-day reminder"
            description="Reminds you to log expenses if you haven't added any today."
          />
          {cfg.endOfDay.enabled && (
            <Field label="Remind me from" hint="Shown at or after this time, only on days with no expenses yet.">
              <Input type="time" value={cfg.endOfDay.time} onChange={(e) => e.target.value && save({ endOfDay: { ...cfg.endOfDay, time: e.target.value } })} className="sm:w-40" />
            </Field>
          )}
        </div>
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-4">
          <Toggle
            checked={cfg.debts.enabled}
            onChange={(enabled) => save({ debts: { ...cfg.debts, enabled } })}
            label="Debt reminders"
            description="For uncleared debts that have a due date — both ones you owe and ones owed to you."
          />
          {cfg.debts.enabled && (
            <Field label="Start reminding" hint="Overdue debts are always included until they're marked Cleared.">
              <Select value={cfg.debts.daysBefore} onChange={(e) => save({ debts: { ...cfg.debts, daysBefore: Number(e.target.value) } })} className="sm:w-56">
                <option value={0}>On the due date</option>
                <option value={1}>1 day before</option>
                <option value={2}>2 days before</option>
                <option value={3}>3 days before</option>
                <option value={7}>1 week before</option>
              </Select>
            </Field>
          )}
        </div>
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <BellRing className="h-4 w-4 text-brand" /> Phone notifications
                {cfg.notifications && permission === 'granted' ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
              </p>
              <p className="mt-0.5 text-xs text-muted">Also show reminders in your phone's notification bar (once per reminder per day).</p>
            </div>
            {cfg.notifications && permission === 'granted' ? (
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={test}>
                  Send test
                </Button>
                <Button size="sm" variant="ghost" onClick={() => save({ notifications: false })}>
                  Turn off
                </Button>
              </div>
            ) : (
              <Button size="sm" icon={BellRing} onClick={enablePhone} disabled={!support.supported || permission === 'denied'}>
                Turn on
              </Button>
            )}
          </div>
          {!support.supported && <p className="rounded-xl bg-owed-soft px-3 py-2 text-xs text-owed">{support.reason} On iPhone, add the app to your Home Screen first (iOS 16.4 or later).</p>}
          {support.supported && permission === 'denied' && (
            <p className="rounded-xl bg-owed-soft px-3 py-2 text-xs text-owed">
              Notifications are blocked for this site. In Chrome: tap the icon left of the address → Permissions → Notifications → Allow. For an installed app: Android Settings → Apps → Kharcha →
              Notifications.
            </p>
          )}
          <p className="text-xs text-muted">
            Browsers only let a web app send notifications while it's open or was used recently. Reminders that arrive when the app is fully closed need a push server, which Kharcha doesn't use yet —
            you'll always see them in the app when you open it.
          </p>
        </div>
      </div>
    </Section>
  )
}

function PasswordSection() {
  const { auth } = useAuth()
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.currentPassword) errs.currentPassword = 'Enter your current password.'
    const p = validatePasswordClient(form.newPassword)
    if (p) errs.newPassword = p
    if (form.confirmPassword !== form.newPassword) errs.confirmPassword = 'Passwords do not match.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await auth.changePassword(form)
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      toast.success('Password changed', { description: 'Other devices have been logged out.' })
    } catch (err) {
      if (err.errors) setErrors(err.errors)
      else toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-3" noValidate>
      <Field label="Current password" error={errors.currentPassword}>
        <Input
          type="password"
          value={form.currentPassword}
          onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
          autoComplete="current-password"
          invalid={!!errors.currentPassword}
        />
      </Field>
      <Field label="New password" error={errors.newPassword}>
        <Input type="password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} autoComplete="new-password" invalid={!!errors.newPassword} />
      </Field>
      <Field label="Confirm new password" error={errors.confirmPassword}>
        <Input type="password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} autoComplete="new-password" invalid={!!errors.confirmPassword} />
      </Field>
      <div className="flex items-center justify-between gap-3 sm:col-span-3">
        <p className="text-xs text-muted">At least 8 characters. Changing it logs out your other devices.</p>
        <Button type="submit" loading={busy}>
          Change password
        </Button>
      </div>
    </form>
  )
}

function QuestionsSection() {
  const { auth, session, refresh } = useAuth()
  const [questions, setQuestions] = useState([])
  const current = session?.securityQuestions || {}
  const [form, setForm] = useState({ currentPassword: '', question1: '', answer1: '', question2: '', answer2: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    auth
      .questions()
      .then((r) => setQuestions(r.questions))
      .catch(() => {})
  }, [auth])
  useEffect(() => {
    setForm((f) => ({ ...f, question1: String(current.question1 || ''), question2: String(current.question2 || '') }))
  }, [current.question1, current.question2])
  const text = (id) => questions.find((q) => q.id === Number(id))?.text
  const save = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.currentPassword) errs.currentPassword = 'Enter your current password.'
    if (!form.question1) errs.question1 = 'Choose a question.'
    if (!form.question2) errs.question2 = 'Choose a question.'
    if (form.question1 && form.question1 === form.question2) errs.question2 = 'Choose two different questions.'
    if (form.answer1.trim().length < 2) errs.answer1 = 'Answer must be at least 2 characters.'
    if (form.answer2.trim().length < 2) errs.answer2 = 'Answer must be at least 2 characters.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await auth.updateSecurityQuestions({ ...form, question1: Number(form.question1), question2: Number(form.question2) })
      setForm((f) => ({ ...f, currentPassword: '', answer1: '', answer2: '' }))
      await refresh()
      toast.success('Security questions updated')
    } catch (err) {
      if (err.errors) setErrors(err.errors)
      else toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      {current.question1 ? (
        <p className="text-xs text-muted">
          Current: “{text(current.question1)}” and “{text(current.question2)}”. Answers are never shown — set new ones to change them.
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Question 1" error={errors.question1}>
          <Select value={form.question1} onChange={(e) => setForm({ ...form, question1: e.target.value })} invalid={!!errors.question1}>
            <option value="">Choose…</option>
            {questions.map((q) => (
              <option key={q.id} value={q.id} disabled={String(q.id) === form.question2}>
                {q.text}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Answer 1" error={errors.answer1}>
          <Input value={form.answer1} onChange={(e) => setForm({ ...form, answer1: e.target.value })} autoComplete="off" invalid={!!errors.answer1} />
        </Field>
        <Field label="Question 2" error={errors.question2}>
          <Select value={form.question2} onChange={(e) => setForm({ ...form, question2: e.target.value })} invalid={!!errors.question2}>
            <option value="">Choose…</option>
            {questions.map((q) => (
              <option key={q.id} value={q.id} disabled={String(q.id) === form.question1}>
                {q.text}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Answer 2" error={errors.answer2}>
          <Input value={form.answer2} onChange={(e) => setForm({ ...form, answer2: e.target.value })} autoComplete="off" invalid={!!errors.answer2} />
        </Field>
        <Field label="Current password" error={errors.currentPassword}>
          <Input
            type="password"
            value={form.currentPassword}
            onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
            autoComplete="current-password"
            invalid={!!errors.currentPassword}
          />
        </Field>
        <div className="flex items-end justify-end">
          <Button type="submit" variant="secondary" loading={busy}>
            Update questions
          </Button>
        </div>
      </div>
    </form>
  )
}

function SecuritySection() {
  const { user } = useAuth()
  return (
    <Section id="security" icon={ShieldCheck} title="Login & security" subtitle={`Signed in as @${user?.username}`}>
      <div className="flex flex-col gap-6">
        <div>
          <p className="mb-3 text-sm font-bold text-ink">Change password</p>
          <PasswordSection />
        </div>
        <div className="border-t border-line pt-5">
          <p className="mb-1 text-sm font-bold text-ink">Security questions</p>
          <p className="mb-3 text-xs text-muted">Used only to reset a forgotten password. Treat the answers like passwords — choose ones nobody could look up.</p>
          <QuestionsSection />
        </div>
      </div>
    </Section>
  )
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function LocalDataCard() {
  const { user } = useAuth()
  const { services, actions } = useData()
  const [local, setLocal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  useEffect(() => {
    inspectLocalData().then(setLocal)
  }, [])
  if (!local) return null
  const c = local.counts
  const doImport = async () => {
    setBusy(true)
    try {
      const r = await migrateLocalData(services, user.username)
      await actions.reload()
      toast.success(`Imported ${r.added.expenses} expenses`, { description: `${r.skipped?.expenses || 0} already existed. Imported recurring items start paused.` })
      setLocal(await inspectLocalData())
    } catch (err) {
      toast.error('Import failed — nothing was changed', { description: err.message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="flex items-center gap-2 text-sm font-bold text-ink">
          <HardDrive className="h-4 w-4 text-brand" /> Data saved on this device (offline version)
        </p>
        <p className="mt-1 text-xs text-muted">
          {plural(c.expenses, 'expense')}, {plural(c.people, 'person', 'people')}, {plural(c.debts, 'debt')}, {plural(c.recurring, 'recurring item')}.{' '}
          {local.migratedTo
            ? `Imported into @${local.migratedTo}${local.migratedAt ? ` on ${new Date(local.migratedAt).toLocaleDateString('en-IN')}` : ''}. The local copy is still kept.`
            : 'Not imported yet.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={local.migratedTo ? 'secondary' : 'primary'} loading={busy} onClick={doImport}>
          {local.migratedTo ? 'Import again (skips duplicates)' : 'Import into my account'}
        </Button>
        <Button size="sm" variant="ghost" className="text-danger" onClick={() => setConfirmRemove(true)}>
          Remove local copy
        </Button>
      </div>
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title="Remove the copy saved on this device?"
        message={
          local.migratedTo
            ? 'Your account already has this data. This only deletes the old offline copy from this browser.'
            : 'This data has NOT been imported into your account yet. Deleting it cannot be undone — import it or download a backup first.'
        }
        confirmText="DELETE"
        confirmLabel="Remove local copy"
        onConfirm={async () => {
          await removeLocalData()
          setLocal(null)
          toast.success('Local copy removed from this browser')
        }}
      />
    </div>
  )
}

function ImportDialog({ result, onClose }) {
  const { actions, expenses } = useData()
  const [mode, setMode] = useState('merge')
  const [confirmReplace, setConfirmReplace] = useState(false)
  const run = async () => {
    const res = await actions.importBackup(result, mode)
    if (mode === 'merge')
      toast.message(
        `Added ${res.added.expenses} expenses, ${res.added.people} people, ${res.added.categories} categories, ${res.added.debts} debts${res.skipped.expenses ? ` · ${res.skipped.expenses} already existed` : ''}`,
      )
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
            <Segmented
              ariaLabel="Import mode"
              className="w-full"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'merge', label: 'Merge (safe)' },
                { value: 'replace', label: 'Replace everything' },
              ]}
            />
          </Field>
          <p className="text-xs text-muted">
            {mode === 'merge'
              ? 'Only records that don’t already exist are added. Categories and people with the same name are matched. Your current data is never overwritten. Imported recurring items start paused so nothing is generated twice.'
              : `All ${expenses.length} current expenses and every other record will be replaced by the backup. Your login is kept.`}
          </p>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmReplace}
        onClose={() => setConfirmReplace(false)}
        title="Replace all data?"
        message="This permanently replaces your current data with the backup. Consider downloading a backup of your current data first."
        confirmText="REPLACE"
        confirmLabel="Replace"
        onConfirm={run}
      />
    </>
  )
}

function DataSection() {
  const { actions, expenses, people, categories, debts, recurring, ctx } = useData()
  const fileRef = useRef(null)
  const [importResult, setImportResult] = useState(null)
  const [confirmClear, setConfirmClear] = useState(false)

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
    <Section id="data" icon={Database} title="Data, backup & export" subtitle="Saved securely in your account">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Expenses', expenses.length],
          ['People', people.length],
          ['Categories', categories.length],
          ['Debts', debts.length],
          ['Recurring', recurring.length],
          ['Stored in', 'Your account'],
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
          <p className="mt-1 text-xs text-muted">A full copy of your account's data as a file. Use it to keep an offline copy or restore after clearing data. Login details are not included.</p>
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
            <ExportMenu
              size="sm"
              label="Export all transactions"
              disabled={!expenses.length}
              getDocument={() =>
                transactionsDocument(
                  [...expenses].sort((a, b) => b.date.localeCompare(a.date)),
                  ctx,
                  { title: 'All transactions', filename: `${APP_NAME}-transactions-all` },
                )
              }
            />
          </div>
        </div>
      </div>

      <LocalDataCard />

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
          <p className="mt-1 text-xs text-muted">Permanently deletes every expense, person, debt, recurring item and custom category from your account. Your login and settings are kept.</p>
        </div>
        <Button size="sm" variant="danger" icon={Trash2} onClick={() => setConfirmClear(true)}>
          Clear all data
        </Button>
      </div>
      <p className="mt-3 text-[11px] text-muted">Your data is saved to your account on the server and is available on every device you log in from.</p>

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

function DeleteAccountSection() {
  const { auth, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ password: '', reason: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const close = () => {
    setOpen(false)
    setForm({ password: '', reason: '', confirm: '' })
    setErrors({})
  }
  const submit = async () => {
    setBusy(true)
    setErrors({})
    try {
      await auth.deleteAccount(form)
      toast.success('Your account has been deleted')
      await logout()
    } catch (err) {
      if (err.errors) setErrors(err.errors)
      else toast.error(err.message)
      setBusy(false)
    }
  }
  return (
    <Section id="delete-account" icon={AlertTriangle} title="Delete account" subtitle="Permanently remove your account and everything in it">
      <div className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger-soft/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-2">
          Deletes your login, every expense, person, debt, recurring item, setting and feedback. This can't be undone — download a backup first if you might need your data.
        </p>
        <Button variant="danger" icon={Trash2} onClick={() => setOpen(true)} className="shrink-0">
          Delete my account
        </Button>
      </div>
      <Modal
        open={open}
        onClose={close}
        title="Delete your account?"
        description="Everything is removed permanently. You'll be logged out."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} disabled={form.confirm !== 'DELETE' || !form.password} onClick={submit}>
              Delete forever
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Your password" error={errors.password}>
            <Input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} invalid={!!errors.password} />
          </Field>
          <Field label="Why are you leaving? (optional)" hint="Helps us improve. Kept without your name.">
            <Input value={form.reason} maxLength={500} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </Field>
          <Field label="Type DELETE to confirm" error={errors.confirm}>
            <Input value={form.confirm} autoCapitalize="characters" autoComplete="off" onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </Section>
  )
}

export default function SettingsPage() {
  const { settings, actions } = useData()
  const { hash } = useLocation()
  const { user, auth, setUser } = useAuth()
  const [name, setName] = useState(user?.name || '')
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
          <Button
            variant="secondary"
            disabled={!name.trim() || name.trim() === user?.name}
            onClick={() =>
              auth
                .updateProfile({ name: name.trim() })
                .then((r) => {
                  setUser(r.user)
                  toast.success('Name updated')
                })
                .catch((err) => toast.error(err.message))
            }
          >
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

      <RemindersSection />
      <SecuritySection />
      <DataSection />
      <DeleteAccountSection />
    </div>
  )
}
