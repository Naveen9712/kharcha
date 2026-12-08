import { motion } from 'framer-motion'
import { CheckCheck, HandCoins, Pencil, Plus, Receipt, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ConfirmDialog, Modal } from '../components/common/Modal'
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Textarea } from '../components/common/ui'
import { ExpenseTable } from '../components/expenses/ExpenseTable'
import { useData } from '../context/DataContext'
import { byPerson } from '../utils/calculations/aggregate'
import { formatINR } from '../utils/currency'
import { formatDisplayDate } from '../utils/date'

function PersonDialog({ person, onClose }) {
  const { actions } = useData()
  const [form, setForm] = useState({ name: person?.name ?? '', phone: person?.phone ?? '', note: person?.note ?? '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (person?.id) await actions.updatePerson(person.id, form)
      else await actions.createPerson(form)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={person?.id ? 'Edit person' : 'Add a person'}
      description="People you add appear in the “Spent with” picker when splitting expenses."
      size="sm"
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
        <Field label="Name" error={error} required>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} data-autofocus />
        </Field>
        <Field label="Phone (optional)">
          <Input type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={20} placeholder="+91" />
        </Field>
        <Field label="Note (optional)">
          <Textarea value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={200} placeholder="e.g. Flatmate, college friend" />
        </Field>
      </form>
    </Modal>
  )
}

function PersonHistory({ person, onClose }) {
  const { analyticsExpenses, debts } = useData()
  const navigate = useNavigate()
  const rows = useMemo(() => analyticsExpenses.filter((e) => e.people.includes(person.id)).sort((a, b) => b.date.localeCompare(a.date) || b.serialNo - a.serialNo), [analyticsExpenses, person.id])
  const theirDebts = debts.filter((d) => d.personId === person.id)
  return (
    <Modal open onClose={onClose} title={person.name} description={`${rows.length} shared expenses · ${theirDebts.length} debts`} size="xl" footer={<Button variant="secondary" icon={Receipt} onClick={() => navigate(`/transactions?person=${person.id}`)}>Open in Transactions</Button>}>
      {theirDebts.length > 0 && (
        <div className="mb-5">
          <h4 className="mb-2 text-sm font-bold text-ink">Debts</h4>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {theirDebts.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-semibold text-ink">{d.direction === 'i_owe' ? 'You owe' : 'Owes you'}</span> <span className="text-muted">· {d.description || 'No reason'} · {formatDisplayDate(d.date)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <b className="text-ink tabular">{formatINR(d.amountPaise)}</b>
                  <Badge tone={d.status === 'cleared' ? 'success' : 'owed'}>{d.status === 'cleared' ? 'Cleared' : 'Not cleared'}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <h4 className="mb-2 text-sm font-bold text-ink">Shared expenses</h4>
      <div className="-mx-5 border-t border-line">
        <ExpenseTable rows={rows} pageSize={10} showActions={false} emptyTitle="No shared expenses yet" />
      </div>
    </Modal>
  )
}

export default function PeoplePage() {
  const { people, analyticsExpenses, debts, ctx, actions } = useData()
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState(null)
  const [history, setHistory] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [settle, setSettle] = useState(null)

  const stats = useMemo(() => new Map(byPerson(analyticsExpenses, ctx.peopleById).map((r) => [r.id, r])), [analyticsExpenses, ctx])
  const debtStats = useMemo(() => {
    const m = new Map()
    for (const d of debts) {
      if (d.status !== 'not_cleared') continue
      const r = m.get(d.personId) || { iOwe: 0, owesMe: 0 }
      if (d.direction === 'i_owe') r.iOwe += d.amountPaise
      else r.owesMe += d.amountPaise
      m.set(d.personId, r)
    }
    return m
  }, [debts])

  const rows = people
    .filter((p) => !query || p.name.toLowerCase().includes(query.toLowerCase()))
    .map((p) => ({ ...p, s: stats.get(p.id) ?? { total: 0, count: 0, owes: 0, share: 0 }, d: debtStats.get(p.id) ?? { iOwe: 0, owesMe: 0 } }))
    .sort((a, b) => b.s.total - a.s.total || a.name.localeCompare(b.name))
  const totalOwed = [...stats.values()].reduce((a, r) => a + r.owes, 0)

  return (
    <div>
      <PageHeader
        title="People & friends"
        description="Everyone you share expenses with. “Spent with” counts the full amount of expenses they were part of."
        actions={
          <Button icon={UserPlus} onClick={() => setDialog({})}>
            Add person
          </Button>
        }
      />
      {people.length > 0 && (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" className="pl-10" aria-label="Search people" />
          </div>
          <p className="text-sm text-muted">
            Unsettled split money owed to you: <b className="text-owed tabular">{formatINR(totalOwed)}</b>
          </p>
        </div>
      )}
      {!people.length ? (
        <Card>
          <EmptyState icon={Users} title="No people yet" description="Add friends and family here, or just type a new name while adding an expense." action={<Button icon={Plus} onClick={() => setDialog({})}>Add person</Button>} />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p, i) => (
            <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.02 }}>
              <Card className="flex h-full flex-col p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-brand-strong text-base font-extrabold text-white dark:text-[#04201d]">{p.name[0]?.toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => setHistory(p)} className="tap-link max-w-full truncate text-left text-sm font-bold text-ink hover:text-brand">
                      {p.name}
                    </button>
                    <p className="truncate text-xs text-muted">{p.note || p.phone || `${p.s.count} shared expense${p.s.count === 1 ? '' : 's'}`}</p>
                  </div>
                  <div className="flex gap-0.5">
                    <Button variant="ghost" size="iconSm" icon={Pencil} onClick={() => setDialog({ person: p })} aria-label={`Edit ${p.name}`} />
                    <Button variant="ghost" size="iconSm" icon={Trash2} onClick={() => setToDelete(p)} aria-label={`Delete ${p.name}`} />
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-surface-2 p-2">
                    <dt className="text-[10px] font-semibold text-muted uppercase">Spent with</dt>
                    <dd className="text-sm font-extrabold text-ink tabular">{formatINR(p.s.total, { whole: true })}</dd>
                  </div>
                  <div className="rounded-xl bg-owed-soft/70 p-2">
                    <dt className="text-[10px] font-semibold text-owed uppercase">Owes you</dt>
                    <dd className="text-sm font-extrabold text-ink tabular">{formatINR(p.s.owes + p.d.owesMe, { whole: true })}</dd>
                  </div>
                  <div className="rounded-xl bg-surface-2 p-2">
                    <dt className="text-[10px] font-semibold text-muted uppercase">You owe</dt>
                    <dd className="text-sm font-extrabold text-ink tabular">{formatINR(p.d.iOwe, { whole: true })}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={Receipt} onClick={() => setHistory(p)}>
                    History
                  </Button>
                  {p.s.owes > 0 && (
                    <Button size="sm" variant="soft" icon={CheckCheck} onClick={() => setSettle(p)}>
                      Settle splits
                    </Button>
                  )}
                  {(p.d.iOwe > 0 || p.d.owesMe > 0) && <Badge tone="owed" icon={HandCoins} className="self-center">open debts</Badge>}
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
      {dialog && <PersonDialog person={dialog.person} onClose={() => setDialog(null)} />}
      {history && <PersonHistory person={history} onClose={() => setHistory(null)} />}
      <ConfirmDialog open={!!toDelete} onClose={() => setToDelete(null)} title={`Remove ${toDelete?.name}?`} message="People linked to expenses, debts or recurring items can't be removed — remove them from those first. Otherwise they'll be deleted permanently." confirmLabel="Remove" onConfirm={() => actions.deletePerson(toDelete.id)} />
      <ConfirmDialog open={!!settle} onClose={() => setSettle(null)} tone="brand" title={`Settle up with ${settle?.name}?`} message={settle ? `Marks ${settle.name}'s ${formatINR(settle.s.owes)} of unsettled split shares as paid.` : ''} confirmLabel="Mark as settled" onConfirm={() => actions.settleAllWithPerson(settle.id)} />
    </div>
  )
}
