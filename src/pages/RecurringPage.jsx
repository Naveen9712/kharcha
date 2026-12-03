import { motion } from 'framer-motion'
import { CalendarClock, Pause, Pencil, Play, Plus, Repeat, Split, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog, Modal } from '../components/common/Modal'
import { Badge, Button, Card, cx, EmptyState, PageHeader, StatCard } from '../components/common/ui'
import { CategoryTag } from '../components/expenses/ExpenseBits'
import { ExpenseForm } from '../components/expenses/ExpenseForm'
import { frequencyLabel, paymentLabel } from '../constants'
import { useData } from '../context/DataContext'
import { monthlyEquivalent } from '../utils/calculations/insights'
import { nextOccurrence } from '../utils/calculations/recurring'
import { formatINR } from '../utils/currency'
import { formatDisplayDate } from '../utils/date'

export default function RecurringPage() {
  const { recurring, peopleById, actions } = useData()
  const [dialog, setDialog] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const active = recurring.filter((r) => r.active)
  const perMonth = active.reduce((a, r) => a + monthlyEquivalent(r), 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Recurring expenses & splits"
        description="Rent, subscriptions, shared bills. Each one creates a real transaction on its due date — daily, weekly, monthly or yearly — never in advance."
        actions={
          <Button icon={Plus} onClick={() => setDialog({})}>
            New recurring
          </Button>
        }
      />
      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard index={0} label="Active" icon={Repeat} value={String(active.length)} hint={`${recurring.length - active.length} paused`} accent="neutral" />
        <StatCard index={1} label="≈ Per month" icon={CalendarClock} value={formatINR(perMonth)} hint="monthly equivalent of active items" />
        <StatCard index={2} label="Shared" icon={Split} accent="owed" value={String(active.filter((r) => r.splitStatus === 'split').length)} hint="active recurring splits" />
      </section>

      {!recurring.length ? (
        <Card>
          <EmptyState icon={Repeat} title="No recurring expenses" description="Set up rent, a shared Netflix plan or a weekly maid payment once — Kharcha adds it automatically when it's due." action={<Button icon={Plus} onClick={() => setDialog({})}>New recurring</Button>} />
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {recurring.map((r, i) => {
            const next = r.active ? nextOccurrence(r) : null
            return (
              <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                <Card className={cx('p-4', !r.active && 'opacity-70')}>
                  <div className="flex items-start gap-3">
                    <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', r.active ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-muted')}>
                      <Repeat className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-ink">{r.description}</p>
                        <Badge tone="brand">{frequencyLabel(r.frequency)}</Badge>
                        {r.splitStatus === 'split' && <Badge tone="owed" icon={Split}>Split</Badge>}
                        {!r.active && <Badge>Paused</Badge>}
                      </div>
                      <CategoryTag categoryId={r.categoryId} subcategoryId={r.subcategoryId} className="mt-1" />
                      <p className="mt-1 text-xs text-muted">
                        {paymentLabel(r.paymentMethod)}
                        {r.people.length > 0 && ` · with ${r.people.map((id) => peopleById.get(id)?.name ?? 'Unknown').join(', ')}`}
                      </p>
                    </div>
                    <p className="text-base font-extrabold text-ink tabular">{formatINR(r.amountPaise)}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-surface-2/70 p-2.5 text-xs">
                    <div>
                      <p className="text-muted">Started</p>
                      <p className="font-semibold text-ink">{formatDisplayDate(r.startDate)}</p>
                    </div>
                    <div>
                      <p className="text-muted">Next due</p>
                      <p className="font-semibold text-ink">{next ? formatDisplayDate(next) : r.active ? 'Ended' : 'Paused'}</p>
                    </div>
                    <div>
                      <p className="text-muted">Created</p>
                      <p className="font-semibold text-ink">
                        {r.generatedCount || 0} txn{r.generatedCount === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap justify-end gap-1">
                    <Button size="sm" variant="ghost" icon={r.active ? Pause : Play} onClick={() => actions.setRecurringActive(r.id, !r.active)}>
                      {r.active ? 'Pause' : 'Resume'}
                    </Button>
                    <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setDialog({ item: r })}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setToDelete(r)} className="hover:text-danger">
                      Delete
                    </Button>
                  </div>
                </Card>
              </motion.div>
            )
          })}
        </div>
      )}

      {dialog && (
        <Modal open onClose={() => setDialog(null)} title={dialog.item ? 'Edit recurring expense' : 'New recurring expense'} description="Due occurrences up to today are created immediately; future ones are created on their date." size="lg">
          <ExpenseForm
            mode="recurring"
            compact
            initial={dialog.item}
            submitLabel={dialog.item ? 'Save changes' : 'Create recurring'}
            onCancel={() => setDialog(null)}
            onSubmit={async (input) => {
              if (dialog.item) await actions.updateRecurring(dialog.item.id, input)
              else await actions.createRecurring(input)
              setDialog(null)
            }}
          />
        </Modal>
      )}
      <ConfirmDialog open={!!toDelete} onClose={() => setToDelete(null)} title={`Delete “${toDelete?.description}”?`} message="No new expenses will be created. Transactions already generated stay in your history." confirmLabel="Delete" onConfirm={() => actions.deleteRecurring(toDelete.id)} />
    </div>
  )
}
