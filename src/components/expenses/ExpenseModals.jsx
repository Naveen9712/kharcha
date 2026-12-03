import { CheckCircle2, CircleDashed, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { paymentLabel, SELF_ID } from '../../constants'
import { useData } from '../../context/DataContext'
import { useUI } from '../../context/UIContext'
import { outstandingOnExpense } from '../../utils/calculations/split'
import { formatINR } from '../../utils/currency'
import { formatDisplayDate } from '../../utils/date'
import { formatSerial } from '../../utils/id'
import { ConfirmDialog, Modal } from '../common/Modal'
import { Badge, Button, cx, Money } from '../common/ui'
import { CategoryTag, StatusBadges } from './ExpenseBits'
import { ExpenseForm } from './ExpenseForm'

export function QuickAddModal() {
  const { quickAdd, closeQuickAdd } = useUI()
  const { actions } = useData()
  const editing = quickAdd.expense
  return (
    <Modal open={quickAdd.open} onClose={closeQuickAdd} title={editing ? `Edit expense ${formatSerial(editing.serialNo)}` : 'Quick add expense'} description={editing ? 'Changes are saved to this transaction.' : 'Tip: press N anywhere to open this. Ctrl/⌘ + Enter saves.'} size="lg">
      {quickAdd.open && (
        <ExpenseForm
          key={editing?.id ?? 'new'}
          compact
          initial={editing}
          allowAddAnother={!editing}
          submitLabel={editing ? 'Save changes' : 'Add expense'}
          onCancel={closeQuickAdd}
          onSubmit={async (input, { addAnother }) => {
            if (editing) await actions.updateExpense(editing.id, input)
            else await actions.createExpense(input)
            if (!addAnother) closeQuickAdd()
          }}
        />
      )}
    </Modal>
  )
}

export function ExpenseDetailModal() {
  const { detail, closeDetail, openQuickAdd } = useUI()
  const { expenses, peopleById, actions } = useData()
  const [confirm, setConfirm] = useState(false)
  const navigate = useNavigate()
  const e = expenses.find((x) => x.id === detail)
  const owed = e ? outstandingOnExpense(e) : 0

  return (
    <>
      <Modal
        open={!!e}
        onClose={closeDetail}
        title={e ? e.description : ''}
        description={e ? `Transaction ${formatSerial(e.serialNo)} · ${formatDisplayDate(e.date, 'EEEE, dd MMM yyyy')}` : ''}
        size="md"
        footer={
          e && (
            <>
              <Button variant="ghost" icon={Trash2} className="mr-auto text-danger" onClick={() => setConfirm(true)}>
                Delete
              </Button>
              <Button
                variant="secondary"
                icon={Pencil}
                onClick={() => {
                  closeDetail()
                  navigate(`/edit/${e.id}`)
                }}
              >
                Full edit
              </Button>
              <Button
                icon={Pencil}
                onClick={() => {
                  closeDetail()
                  openQuickAdd(e)
                }}
              >
                Quick edit
              </Button>
            </>
          )
        }
      >
        {e && (
          <div className="flex flex-col gap-5">
            <div className="rounded-2xl bg-surface-2 p-4">
              <p className="text-xs font-semibold text-muted uppercase">Amount</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-ink tabular">{formatINR(e.amountPaise)}</p>
              <StatusBadges expense={e} className="mt-3" />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Category</dt>
                <dd className="mt-0.5">
                  <CategoryTag categoryId={e.categoryId} subcategoryId={e.subcategoryId} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Payment method</dt>
                <dd className="mt-0.5 font-semibold text-ink">{paymentLabel(e.paymentMethod)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted">Spent with</dt>
                <dd className="mt-0.5 font-semibold text-ink">{e.people.length ? e.people.map((id) => peopleById.get(id)?.name ?? 'Unknown').join(', ') : 'Just you'}</dd>
              </div>
              {e.notes && (
                <div className="col-span-2">
                  <dt className="text-xs text-muted">Notes</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-ink-2">{e.notes}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-muted">Created</dt>
                <dd className="mt-0.5 text-xs text-ink-2">{new Date(e.createdAt).toLocaleString('en-IN')}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Last updated</dt>
                <dd className="mt-0.5 text-xs text-ink-2">{new Date(e.updatedAt).toLocaleString('en-IN')}</dd>
              </div>
            </dl>

            {e.splitStatus === 'split' && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-bold text-ink">Split breakdown</h4>
                  {owed > 0 && <Badge tone="owed">{formatINR(owed)} pending</Badge>}
                </div>
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {e.shares.map((s) => {
                    const self = s.personId === SELF_ID
                    return (
                      <li key={s.personId} className="flex items-center justify-between gap-3 px-3 py-2.5">
                        <span className="text-sm font-semibold text-ink">{self ? 'You' : (peopleById.get(s.personId)?.name ?? 'Unknown')}</span>
                        <span className="flex items-center gap-3">
                          <Money paise={s.amountPaise} className="text-sm font-bold text-ink" />
                          {self ? (
                            <span className="w-[104px] text-right text-xs text-muted">your share</span>
                          ) : (
                            <button type="button" onClick={() => actions.toggleShareSettled(e.id, s.personId)} className={cx('inline-flex w-[104px] items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition', s.settled ? 'bg-success-soft text-success' : 'bg-owed-soft text-owed hover:brightness-95')}>
                              {s.settled ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
                              {s.settled ? 'Settled' : 'Mark paid'}
                            </button>
                          )}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={e.settlementStatus === 'settled' ? 'soft' : 'secondary'} icon={CheckCircle2} onClick={() => actions.setSettlement(e.id, 'settled')} disabled={e.settlementStatus === 'settled'}>
                Mark settled
              </Button>
              <Button size="sm" variant="secondary" icon={CircleDashed} onClick={() => actions.setSettlement(e.id, 'not_settled')} disabled={e.settlementStatus === 'not_settled'}>
                Mark not settled
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete this expense?"
        message={e ? `${formatSerial(e.serialNo)} · ${e.description} · ${formatINR(e.amountPaise)} will be permanently removed. Its serial number will not be reused.` : ''}
        confirmLabel="Delete"
        onConfirm={async () => {
          await actions.deleteExpense(e.id)
          closeDetail()
        }}
      />
    </>
  )
}
