import { AnimatePresence, motion } from 'framer-motion'
import { Banknote, CheckCircle2, CircleDashed, CreditCard, Landmark, MoreHorizontal, Smartphone, Split, Users, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FREQUENCIES, PAYMENT_METHODS, SELF_ID } from '../../constants'
import { useData } from '../../context/DataContext'
import { computeShares } from '../../utils/calculations/split'
import { formatINR, paiseToInput, rupeesToPaise } from '../../utils/currency'
import { todayISO } from '../../utils/date'
import { PeoplePicker, SubcategoryPicker } from '../common/pickers'
import { AmountInput, Button, ColorDot, cx, Field, Input, Segmented, Select, Textarea, Toggle } from '../common/ui'

const PM_ICONS = { cash: Banknote, upi: Smartphone, debit_card: CreditCard, credit_card: Wallet, bank_transfer: Landmark, other: MoreHorizontal }

function initialState(source, settings, isRecurring) {
  const today = todayISO()
  if (!source) {
    return {
      amount: '',
      date: today,
      categoryId: '',
      subcategoryId: null,
      description: '',
      paymentMethod: settings.defaultPaymentMethod || 'upi',
      notes: '',
      participants: [],
      splitStatus: 'not_split',
      splitMethod: 'equal',
      includeSelf: true,
      customShares: {},
      settlementStatus: 'settled',
      frequency: 'monthly',
      startDate: today,
      endDate: '',
    }
  }
  return {
    amount: paiseToInput(source.amountPaise),
    date: source.date || today,
    categoryId: source.categoryId,
    subcategoryId: source.subcategoryId || null,
    description: source.description || '',
    paymentMethod: source.paymentMethod,
    notes: source.notes || '',
    participants: (source.people || []).map((id) => ({ key: id, id, name: source.__peopleById?.get(id)?.name ?? 'Unknown' })),
    splitStatus: source.splitStatus || 'not_split',
    splitMethod: source.splitMethod || 'equal',
    includeSelf: source.includeSelf !== false,
    customShares: isRecurring
      ? Object.fromEntries(Object.entries(source.customShares || {}).map(([k, v]) => [k, paiseToInput(v)]))
      : Object.fromEntries((source.shares || []).map((s) => [s.personId, paiseToInput(s.amountPaise)])),
    settlementStatus: source.settlementStatus || 'settled',
    frequency: source.frequency || 'monthly',
    startDate: source.startDate || today,
    endDate: source.endDate || '',
  }
}

/**
 * Shared expense form — used by the Add Expense page, the Quick Add modal and recurring templates.
 * onSubmit(input) must return a promise; ValidationError.errors are mapped onto fields.
 */
export function ExpenseForm({ initial, onSubmit, onCancel, submitLabel = 'Save expense', compact = false, mode = 'expense', allowAddAnother = false }) {
  const { categories, people, peopleById, settings, actions, expenses } = useData()
  const isRecurring = mode === 'recurring'
  const [form, setForm] = useState(() => initialState(initial ? { ...initial, __peopleById: peopleById } : null, settings, isRecurring))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const today = todayISO()

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    const keys = Object.keys(patch)
    setErrors((e) => {
      const n = { ...e }
      keys.forEach((k) => delete n[k === 'amount' ? 'amount' : k])
      if (keys.some((k) => ['participants', 'customShares', 'splitStatus', 'includeSelf', 'splitMethod', 'amount'].includes(k))) delete n.shares
      return n
    })
  }

  const category = categories.find((c) => c.id === form.categoryId)
  const totalPaise = rupeesToPaise(form.amount)
  const validTotal = Number.isInteger(totalPaise) && totalPaise > 0
  const isSplit = form.splitStatus === 'split'

  const participantsKeys = [...(form.includeSelf ? [SELF_ID] : []), ...form.participants.map((p) => p.key)]
  const sharePreview = useMemo(() => {
    if (!isSplit || !validTotal || !form.participants.length) return null
    const custom = Object.fromEntries(Object.entries(form.customShares).map(([k, v]) => [k, rupeesToPaise(v || '0')]))
    return computeShares({ totalPaise, participants: participantsKeys, method: form.splitMethod, customAmounts: custom })
  }, [isSplit, validTotal, totalPaise, form.participants, form.customShares, form.splitMethod, form.includeSelf]) // eslint-disable-line react-hooks/exhaustive-deps

  const descriptionSuggestions = useMemo(() => {
    const seen = new Set()
    const out = []
    for (let i = expenses.length - 1; i >= 0 && out.length < 40; i -= 1) {
      const d = expenses[i].description
      if (d && !seen.has(d.toLowerCase())) {
        seen.add(d.toLowerCase())
        out.push(d)
      }
    }
    return out
  }, [expenses])

  const buildInput = () => {
    const customShares = {}
    if (form.splitMethod === 'custom') for (const [k, v] of Object.entries(form.customShares)) customShares[k] = rupeesToPaise(v || '0')
    const input = {
      amountPaise: totalPaise,
      date: form.date,
      categoryId: form.categoryId,
      subcategoryId: form.subcategoryId,
      description: form.description,
      paymentMethod: form.paymentMethod,
      notes: form.notes,
      participants: form.participants,
      splitStatus: form.splitStatus,
      splitMethod: form.splitMethod,
      includeSelf: form.includeSelf,
      customShares,
      settlementStatus: form.settlementStatus,
    }
    if (isRecurring) Object.assign(input, { frequency: form.frequency, startDate: form.startDate, endDate: form.endDate || null })
    return input
  }

  const localValidate = () => {
    const e = {}
    if (!validTotal) e.amount = form.amount ? 'Enter a valid amount (max 2 decimals).' : 'Enter an amount.'
    if (!form.categoryId) e.categoryId = 'Choose a category.'
    if (!form.description.trim()) e.description = 'Describe what this was for.'
    if (!isRecurring && form.date > today) e.date = 'Future dates are not allowed.'
    if (isSplit && !form.participants.length) e.shares = 'Add at least one person to split with.'
    if (sharePreview?.error) e.shares = sharePreview.error
    return e
  }

  const submit = async (addAnother = false) => {
    const local = localValidate()
    if (Object.keys(local).length) {
      setErrors(local)
      return
    }
    setSaving(true)
    try {
      await onSubmit(buildInput(), { addAnother })
      if (addAnother) {
        setForm((f) => ({ ...initialState(null, settings, isRecurring), date: f.date, paymentMethod: f.paymentMethod, categoryId: f.categoryId }))
        setErrors({})
      }
    } catch (err) {
      if (err?.errors) setErrors(err.errors)
    } finally {
      setSaving(false)
    }
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      submit(false)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit(false)
      }}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-5"
      noValidate
    >
      {/* Amount + date */}
      <div className={cx('grid gap-4', compact ? 'grid-cols-1 sm:grid-cols-[1fr_170px]' : 'sm:grid-cols-[1fr_190px]')}>
        <Field label="Amount" error={errors.amount} required>
          <AmountInput large value={form.amount} onChange={(e) => set({ amount: e.target.value })} invalid={!!errors.amount} data-autofocus aria-label="Amount in rupees" />
        </Field>
        {isRecurring ? (
          <Field label="Repeats" error={errors.frequency} required>
            <Select value={form.frequency} onChange={(e) => set({ frequency: e.target.value })} className="h-14 text-base font-semibold">
              {FREQUENCIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field label="Date" error={errors.date} required>
            <Input type="date" max={today} value={form.date} onChange={(e) => set({ date: e.target.value })} invalid={!!errors.date} className="h-14 text-base font-semibold" />
          </Field>
        )}
      </div>

      {isRecurring && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date" error={errors.startDate} hint="Expenses are created on each due date — never ahead of time." required>
            <Input type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} invalid={!!errors.startDate} />
          </Field>
          <Field label="End date (optional)" error={errors.endDate}>
            <Input type="date" value={form.endDate} min={form.startDate} onChange={(e) => set({ endDate: e.target.value })} invalid={!!errors.endDate} />
          </Field>
        </div>
      )}

      <Field label="Description" error={errors.description} required>
        <Input list="kharcha-desc-suggestions" placeholder="What was it for? e.g. Dinner at Paradise" value={form.description} maxLength={200} onChange={(e) => set({ description: e.target.value })} invalid={!!errors.description} />
        <datalist id="kharcha-desc-suggestions">
          {descriptionSuggestions.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
      </Field>

      {/* Category */}
      <Field label="Category" error={errors.categoryId} required>
        {compact ? (
          <Select value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value, subcategoryId: null })} invalid={!!errors.categoryId}>
            <option value="">Choose a category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        ) : (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
            {categories.map((c) => {
              const active = c.id === form.categoryId
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => set({ categoryId: c.id, subcategoryId: null })}
                  className={cx('inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all', active ? 'border-transparent text-white shadow-sm' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}
                  style={active ? { background: c.color } : undefined}
                >
                  {!active && <ColorDot color={c.color} />}
                  {c.name}
                </button>
              )
            })}
          </div>
        )}
      </Field>

      <Field label="Subcategory" error={errors.subcategoryId} hint={category ? `Type your own under ${category.name} with +` : undefined}>
        <SubcategoryPicker category={category} value={form.subcategoryId} onChange={(id) => set({ subcategoryId: id })} onCreate={(name) => actions.addSubcategory(form.categoryId, name).catch(() => null)} />
      </Field>

      {/* Payment method */}
      <Field label="Payment method" error={errors.paymentMethod} required>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {PAYMENT_METHODS.map((pm) => {
            const Icon = PM_ICONS[pm.id]
            const active = form.paymentMethod === pm.id
            return (
              <button key={pm.id} type="button" onClick={() => set({ paymentMethod: pm.id })} aria-pressed={active} className={cx('flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition', active ? 'border-brand bg-brand-soft text-brand-ink' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}>
                <Icon className="h-4 w-4" />
                {pm.label}
              </button>
            )
          })}
        </div>
      </Field>

      {/* People & split */}
      <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Users className="h-4 w-4 text-muted" />
          <span className="text-sm font-bold text-ink">People & split</span>
        </div>
        <Field label="Spent with" hint="Pick saved people or type a new name and press Enter. Add as many as you like.">
          <PeoplePicker people={people} value={form.participants} onChange={(participants) => set({ participants })} invalid={!!errors.shares && !form.participants.length} />
        </Field>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Split">
            <Segmented
              ariaLabel="Split status"
              className="w-full"
              value={form.splitStatus}
              onChange={(v) => set({ splitStatus: v, settlementStatus: v === 'split' ? 'not_settled' : 'settled' })}
              options={[
                { value: 'not_split', label: 'Not split' },
                { value: 'split', label: 'Split', icon: Split, activeClass: 'text-brand-ink' },
              ]}
            />
          </Field>
          <Field label="Settlement">
            <Segmented
              ariaLabel="Settlement status"
              className="w-full"
              value={form.settlementStatus}
              onChange={(v) => set({ settlementStatus: v })}
              options={[
                { value: 'settled', label: 'Settled', icon: CheckCircle2, activeClass: 'text-success' },
                { value: 'not_settled', label: 'Not settled', icon: CircleDashed, activeClass: 'text-owed' },
              ]}
            />
          </Field>
        </div>

        <AnimatePresence initial={false}>
          {isSplit && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Toggle checked={form.includeSelf} onChange={(v) => set({ includeSelf: v })} label="Include my share" description="Turn off if you paid entirely for others." />
                  <Segmented size="sm" ariaLabel="Split method" value={form.splitMethod} onChange={(v) => set({ splitMethod: v })} options={[{ value: 'equal', label: 'Equally' }, { value: 'custom', label: 'Custom amounts' }]} />
                </div>
                {!form.participants.length ? (
                  <p className="rounded-xl bg-owed-soft px-3 py-2 text-xs font-medium text-owed">Add at least one person above to split this expense.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
                    {participantsKeys.map((key) => {
                      const name = key === SELF_ID ? 'You' : form.participants.find((p) => p.key === key)?.name
                      const share = sharePreview?.shares?.find((s) => s.key === key)
                      return (
                        <li key={key} className="flex items-center justify-between gap-3 px-3 py-2">
                          <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                            <span className={cx('grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold', key === SELF_ID ? 'bg-brand text-white dark:text-[#04201d]' : 'bg-surface-2 text-ink-2')}>{name?.[0]?.toUpperCase()}</span>
                            {name}
                          </span>
                          {form.splitMethod === 'custom' ? (
                            <div className="w-36">
                              <AmountInput value={form.customShares[key] ?? ''} onChange={(e) => set({ customShares: { ...form.customShares, [key]: e.target.value } })} aria-label={`${name}'s share`} />
                            </div>
                          ) : (
                            <span className="text-sm font-bold text-ink tabular">{share ? formatINR(share.amountPaise) : '—'}</span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
                {form.splitMethod === 'custom' && validTotal && sharePreview?.difference != null && (
                  <p className={cx('text-xs font-semibold', sharePreview.difference === 0 ? 'text-success' : 'text-owed')}>
                    {sharePreview.difference > 0 ? `${formatINR(sharePreview.difference)} left to assign` : `${formatINR(-sharePreview.difference)} over the total`}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {errors.shares && <p className="mt-3 text-xs font-medium text-danger">{errors.shares}</p>}
      </div>

      {!compact && (
        <Field label="Notes (optional)" error={errors.notes}>
          <Textarea placeholder="Anything else worth remembering" maxLength={1000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        {allowAddAnother && (
          <Button variant="secondary" onClick={() => submit(true)} disabled={saving}>
            Save & add another
          </Button>
        )}
        <Button type="submit" loading={saving} size="lg">
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
