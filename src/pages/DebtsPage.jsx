import { motion } from 'framer-motion'
import { AlarmClock, ArrowDownLeft, ArrowUpRight, CheckCircle2, CircleDashed, HandCoins, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ExportMenu } from '../components/common/ExportMenu'
import { ConfirmDialog, Modal } from '../components/common/Modal'
import { AmountInput, Badge, Button, Card, cx, EmptyState, Field, Input, PageHeader, Segmented, StatCard, Textarea } from '../components/common/ui'
import { useData } from '../context/DataContext'
import { debtsDocument } from '../services/reportService'
import { formatINR, paiseToInput, rupeesToPaise } from '../utils/currency'
import { formatDisplayDate, todayISO } from '../utils/date'
import { debtDueInfo, describeDue, reminderSettings } from '../utils/calculations/reminders'

function DebtDialog({ debt, onClose }) {
  const { actions, people, peopleById } = useData()
  const today = todayISO()
  const [form, setForm] = useState({
    personName: debt ? (peopleById.get(debt.personId)?.name ?? '') : '',
    direction: debt?.direction ?? 'i_owe',
    amount: debt ? paiseToInput(debt.amountPaise) : '',
    description: debt?.description ?? '',
    date: debt?.date ?? today,
    dueDate: debt?.dueDate ?? '',
    status: debt?.status ?? 'not_cleared',
  })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const save = async (e) => {
    e?.preventDefault()
    const amountPaise = rupeesToPaise(form.amount)
    const local = {}
    if (!form.personName.trim()) local.person = "Enter the person's name."
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) local.amount = 'Enter a valid amount.'
    if (form.date > today) local.date = 'Future dates are not allowed.'
    if (form.dueDate && form.dueDate < form.date) local.dueDate = 'Due date cannot be before the debt date.'
    if (Object.keys(local).length) return setErrors(local)
    const existing = people.find((p) => p.name.toLowerCase() === form.personName.trim().toLowerCase())
    const input = { personId: existing?.id, personName: form.personName, direction: form.direction, amountPaise, description: form.description, date: form.date, dueDate: form.dueDate || null, status: form.status }
    setBusy(true)
    try {
      if (debt) await actions.updateDebt(debt.id, input)
      else await actions.createDebt(input)
      onClose()
    } catch (err) {
      if (err.errors) setErrors(err.errors)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={debt ? 'Edit debt' : 'Record a debt'}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="flex flex-col gap-4">
        <Segmented
          ariaLabel="Direction"
          className="w-full"
          value={form.direction}
          onChange={(v) => set({ direction: v })}
          options={[
            { value: 'i_owe', label: 'I owe them', icon: ArrowUpRight, activeClass: 'text-danger' },
            { value: 'owes_me', label: 'They owe me', icon: ArrowDownLeft, activeClass: 'text-success' },
          ]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Person" error={errors.person} required>
            <Input list="kharcha-people" value={form.personName} onChange={(e) => set({ personName: e.target.value })} placeholder="Name" data-autofocus />
            <datalist id="kharcha-people">
              {people.map((p) => (
                <option key={p.id} value={p.name} />
              ))}
            </datalist>
          </Field>
          <Field label="Amount" error={errors.amount} required>
            <AmountInput value={form.amount} onChange={(e) => set({ amount: e.target.value })} invalid={!!errors.amount} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" error={errors.date} required>
            <Input type="date" max={today} value={form.date} onChange={(e) => set({ date: e.target.value })} invalid={!!errors.date} />
          </Field>
          <Field label="Due date (optional)" error={errors.dueDate} hint="You'll get a reminder before it's due.">
            <Input type="date" min={form.date} value={form.dueDate} onChange={(e) => set({ dueDate: e.target.value })} invalid={!!errors.dueDate} />
          </Field>
        </div>
        <Field label="Reason / description" error={errors.description}>
          <Textarea value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={300} placeholder="e.g. Borrowed for train tickets" />
        </Field>
        <Field label="Status">
          <Segmented
            ariaLabel="Status"
            value={form.status}
            onChange={(v) => set({ status: v })}
            options={[
              { value: 'not_cleared', label: 'Not cleared', icon: CircleDashed, activeClass: 'text-owed' },
              { value: 'cleared', label: 'Cleared', icon: CheckCircle2, activeClass: 'text-success' },
            ]}
          />
        </Field>
      </form>
    </Modal>
  )
}

export default function DebtsPage() {
  const { debts, peopleById, ctx, actions, settings, today } = useData()
  const [params] = useSearchParams()
  const lead = reminderSettings(settings).debts.daysBefore
  const [dialog, setDialog] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [status, setStatus] = useState(() => (params.get('status') === 'due' ? 'due' : 'not_cleared'))
  const [direction, setDirection] = useState('all')

  const open = debts.filter((d) => d.status === 'not_cleared')
  const iOwe = open.filter((d) => d.direction === 'i_owe').reduce((a, d) => a + d.amountPaise, 0)
  const owesMe = open.filter((d) => d.direction === 'owes_me').reduce((a, d) => a + d.amountPaise, 0)
  const rows = useMemo(
    () =>
      debts
        .filter((d) => {
          if (direction !== 'all' && d.direction !== direction) return false
          if (status === 'due') {
            const info = debtDueInfo(d, today)
            return info && info.days <= lead
          }
          return status === 'all' || d.status === status
        })
        .sort((a, b) => (status === 'due' ? a.dueDate.localeCompare(b.dueDate) : b.date.localeCompare(a.date))),
    [debts, status, direction, today, lead],
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Debts"
        description="Money you've borrowed or lent outside of split expenses. Mark each one cleared when it's repaid."
        actions={
          <>
            <ExportMenu label="Export" disabled={!debts.length} getDocument={() => debtsDocument(rows, ctx)} />
            <Button icon={Plus} onClick={() => setDialog({})}>
              Record debt
            </Button>
          </>
        }
      />
      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard index={0} label="You owe" icon={ArrowUpRight} accent="danger" value={formatINR(iOwe)} hint={`${open.filter((d) => d.direction === 'i_owe').length} not cleared`} />
        <StatCard index={1} label="Owed to you" icon={ArrowDownLeft} accent="success" value={formatINR(owesMe)} hint={`${open.filter((d) => d.direction === 'owes_me').length} not cleared`} />
        <StatCard index={2} label="Net position" icon={HandCoins} accent="neutral" value={`${owesMe - iOwe >= 0 ? '+' : '−'}${formatINR(Math.abs(owesMe - iOwe))}`} hint={owesMe - iOwe >= 0 ? 'in your favour' : 'you owe overall'} />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <Segmented size="sm" ariaLabel="Status filter" value={status} onChange={setStatus} options={[{ value: 'not_cleared', label: 'Not cleared' }, { value: 'due', label: 'Due / overdue' }, { value: 'cleared', label: 'Cleared' }, { value: 'all', label: 'All' }]} />
          <Segmented size="sm" ariaLabel="Direction filter" value={direction} onChange={setDirection} options={[{ value: 'all', label: 'Both' }, { value: 'i_owe', label: 'I owe' }, { value: 'owes_me', label: 'Owed to me' }]} />
        </div>
        {!rows.length ? (
          <EmptyState icon={HandCoins} title={debts.length ? 'Nothing here' : 'No debts recorded'} description={debts.length ? (status === 'due' ? `No uncleared debts are overdue or due within ${lead} day${lead === 1 ? '' : 's'}.` : 'No debts match these filters.') : 'Record money you borrowed or lent to keep track until it’s repaid.'} action={!debts.length && <Button icon={Plus} onClick={() => setDialog({})}>Record debt</Button>} />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((d, i) => {
              const cleared = d.status === 'cleared'
              const mine = d.direction === 'i_owe'
              return (
                <motion.li key={d.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 10) * 0.02 }} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', mine ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success')}>{mine ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">
                        {mine ? 'You owe ' : ''}
                        {peopleById.get(d.personId)?.name ?? 'Unknown'}
                        {mine ? '' : ' owes you'}
                      </p>
                      {(() => {
                        const info = debtDueInfo(d, today)
                        if (!info) return null
                        const urgent = info.days <= lead
                        return (
                          <Badge tone={info.state === 'overdue' ? 'danger' : urgent ? 'owed' : 'neutral'} icon={AlarmClock} className="mt-0.5">
                            {urgent ? describeDue(info) : `Due ${formatDisplayDate(d.dueDate, 'dd MMM yyyy')}`}
                          </Badge>
                        )
                      })()}
                      <p className="truncate text-xs text-muted">
                        {d.description || 'No reason given'} · {formatDisplayDate(d.date)}
                        {cleared && d.clearedAt && ` · cleared ${new Date(d.clearedAt).toLocaleDateString('en-IN')}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className={cx('text-base font-extrabold tabular', cleared ? 'text-muted line-through' : 'text-ink')}>{formatINR(d.amountPaise)}</span>
                    <button type="button" onClick={() => actions.setDebtStatus(d.id, cleared ? 'not_cleared' : 'cleared')} className={cx('inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold sm:px-2.5 sm:py-1.5 transition', cleared ? 'bg-success-soft text-success' : 'bg-owed-soft text-owed hover:brightness-95')} title="Toggle cleared">
                      {cleared ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
                      {cleared ? 'Cleared' : 'Not cleared'}
                    </button>
                    <span className="flex">
                      <Button variant="ghost" size="iconSm" icon={Pencil} onClick={() => setDialog({ debt: d })} aria-label="Edit debt" />
                      <Button variant="ghost" size="iconSm" icon={Trash2} onClick={() => setToDelete(d)} aria-label="Delete debt" />
                    </span>
                  </div>
                </motion.li>
              )
            })}
          </ul>
        )}
      </Card>
      <p className="text-xs text-muted">
        <Badge tone="neutral">Note</Badge> Debts are tracked separately and are not counted as spending in reports. Split shares friends owe you appear on the People page.
      </p>
      {dialog && <DebtDialog debt={dialog.debt} onClose={() => setDialog(null)} />}
      <ConfirmDialog open={!!toDelete} onClose={() => setToDelete(null)} title="Delete this debt?" message={toDelete ? `${formatINR(toDelete.amountPaise)} with ${peopleById.get(toDelete.personId)?.name ?? 'Unknown'} will be removed permanently.` : ''} confirmLabel="Delete" onConfirm={() => actions.deleteDebt(toDelete.id)} />
    </div>
  )
}
