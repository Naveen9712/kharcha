import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Pencil, Plus, Tags, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ConfirmDialog, Modal } from '../components/common/Modal'
import { Badge, Button, Card, cx, Field, Input, PageHeader, Select } from '../components/common/ui'
import { CATEGORY_COLOR_SWATCHES } from '../constants'
import { useData } from '../context/DataContext'
import { byCategory } from '../utils/calculations/aggregate'
import { formatINR } from '../utils/currency'

function CategoryDialog({ open, onClose, category }) {
  const { actions } = useData()
  const [name, setName] = useState(category?.name ?? '')
  const [color, setColor] = useState(category?.color ?? CATEGORY_COLOR_SWATCHES[0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (category) await actions.updateCategory(category.id, { name, color })
      else await actions.createCategory({ name, color })
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={category ? 'Edit category' : 'New category'}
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
        <Field label="Name" error={error}>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Pets" data-autofocus />
        </Field>
        <Field label="Colour">
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLOR_SWATCHES.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} className={cx('grid h-8 w-8 place-items-center rounded-full ring-offset-2 ring-offset-surface transition', color === c && 'ring-2 ring-ink')} style={{ background: c }} aria-label={`Colour ${c}`}>
                {color === c && <Check className="h-4 w-4 text-white" />}
              </button>
            ))}
            <label className="relative grid h-8 w-8 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-line-strong text-muted" title="Custom colour">
              <Plus className="h-4 w-4" />
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Custom colour" />
            </label>
          </div>
        </Field>
        <div className="flex items-center gap-2 rounded-xl bg-surface-2 p-3 text-sm">
          <span className="h-3 w-3 rounded-full" style={{ background: color }} /> <b className="text-ink">{name || 'Preview'}</b>
        </div>
      </form>
    </Modal>
  )
}

function DeleteCategoryDialog({ category, onClose }) {
  const { actions, categories } = useData()
  const [usage, setUsage] = useState(null)
  const [target, setTarget] = useState('')
  const open = !!category
  useEffect(() => {
    setUsage(null)
    setTarget('')
    if (category) actions.categoryUsage(category.id).then(setUsage)
  }, [category, actions])
  const used = usage ? usage.expenses + usage.recurring : 0
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`Delete “${category?.name}”?`}
      confirmLabel={used ? 'Move & delete' : 'Delete'}
      confirmDisabled={usage === null || (used > 0 && !target)}
      onConfirm={async () => {
        if (used && !target) throw new Error('Pick a category')
        await actions.deleteCategory(category.id, used ? { reassignTo: target } : undefined)
      }}
      message={
        usage === null
          ? 'Checking usage…'
          : used
            ? `It's used by ${usage.expenses} expense(s)${usage.recurring ? ` and ${usage.recurring} recurring item(s)` : ''}. Choose where to move them — nothing will be lost.`
            : 'No expenses use this category. It will be removed permanently.'
      }
    >
      {used > 0 && (
        <Field label="Move items to" className="mt-3">
          <Select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Choose a category…</option>
            {categories
              .filter((c) => c.id !== category?.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
          {!target && <p className="text-xs text-owed">Required before deleting.</p>}
        </Field>
      )}
    </ConfirmDialog>
  )
}

function SubcategoryRow({ category, sub, stats }) {
  const { actions } = useData()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(sub.name)
  const [confirm, setConfirm] = useState(false)
  const save = async () => {
    try {
      await actions.renameSubcategory(category.id, sub.id, name)
      setEditing(false)
    } catch {
      /* toast shown */
    }
  }
  return (
    <li className="flex items-center justify-between gap-2 py-1.5 pl-2">
      {editing ? (
        <div className="flex flex-1 gap-1.5">
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8 text-xs" autoFocus onKeyDown={(e) => e.key === 'Enter' && save()} />
          <Button size="iconSm" icon={Check} onClick={save} aria-label="Save" />
          <Button size="iconSm" variant="ghost" icon={X} onClick={() => setEditing(false)} aria-label="Cancel" />
        </div>
      ) : (
        <>
          <span className="text-sm text-ink-2">
            {sub.name} <span className="text-xs text-muted">· {stats?.count ?? 0}× · {formatINR(stats?.total ?? 0, { whole: true })}</span>
          </span>
          <span className="flex gap-0.5">
            <Button variant="ghost" size="iconSm" icon={Pencil} onClick={() => setEditing(true)} aria-label={`Rename ${sub.name}`} />
            <Button variant="ghost" size="iconSm" icon={Trash2} onClick={() => setConfirm(true)} aria-label={`Delete ${sub.name}`} />
          </span>
        </>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title={`Remove subcategory “${sub.name}”?`} message="Expenses keep their category; only this subcategory label is cleared from them." confirmLabel="Remove" onConfirm={() => actions.deleteSubcategory(category.id, sub.id)} />
    </li>
  )
}

export default function CategoriesPage() {
  const { categories, analyticsExpenses, ctx, actions } = useData()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState(null) // {category?}
  const [toDelete, setToDelete] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [newSub, setNewSub] = useState('')
  const stats = useMemo(() => new Map(byCategory(analyticsExpenses, ctx.categoriesById).map((r) => [r.id, r])), [analyticsExpenses, ctx])
  const subStats = useMemo(() => {
    const m = new Map()
    for (const e of analyticsExpenses) {
      if (!e.subcategoryId) continue
      const r = m.get(e.subcategoryId) || { count: 0, total: 0 }
      r.count += 1
      r.total += e.amountPaise
      m.set(e.subcategoryId, r)
    }
    return m
  }, [analyticsExpenses])
  const grand = analyticsExpenses.reduce((a, e) => a + e.amountPaise, 0)

  const addSub = async (catId) => {
    if (!newSub.trim()) return
    try {
      await actions.addSubcategory(catId, newSub)
      setNewSub('')
    } catch {
      /* toast shown */
    }
  }

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Organise spending with categories and your own subcategories. Totals are all-time."
        actions={
          <Button icon={Plus} onClick={() => setDialog({})}>
            New category
          </Button>
        }
      />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((c, i) => {
          const s = stats.get(c.id)
          const open = expanded === c.id
          return (
            <motion.div key={c.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }}>
              <Card className="overflow-hidden">
                <div className="flex items-center gap-3 p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: c.color }}>
                    <Tags className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold text-ink">{c.name}</p>
                      {c.isDefault && <Badge>Default</Badge>}
                    </div>
                    <button type="button" onClick={() => navigate(`/transactions?category=${c.id}`)} className="tap-link text-left text-xs text-muted hover:text-brand">
                      <span className="font-bold text-ink tabular">{formatINR(s?.total ?? 0)}</span> · {s?.count ?? 0} txns · {grand ? (((s?.total ?? 0) / grand) * 100).toFixed(1) : '0.0'}%
                    </button>
                  </div>
                  <div className="flex gap-0.5">
                    <Button variant="ghost" size="iconSm" icon={Pencil} onClick={() => setDialog({ category: c })} aria-label={`Edit ${c.name}`} />
                    <Button variant="ghost" size="iconSm" icon={Trash2} onClick={() => setToDelete(c)} aria-label={`Delete ${c.name}`} />
                  </div>
                </div>
                <div className="h-1 bg-surface-2">
                  <div className="h-full" style={{ width: `${grand ? ((s?.total ?? 0) / grand) * 100 : 0}%`, background: c.color }} />
                </div>
                <button type="button" onClick={() => setExpanded(open ? null : c.id)} className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-ink-2 hover:bg-surface-2/60" aria-expanded={open}>
                  {c.subcategories?.length || 0} subcategor{c.subcategories?.length === 1 ? 'y' : 'ies'}
                  <ChevronDown className={cx('h-4 w-4 transition', open && 'rotate-180')} />
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden border-t border-line">
                      <div className="p-3">
                        <ul className="divide-y divide-line">
                          {(c.subcategories || []).map((sub) => (
                            <SubcategoryRow key={sub.id} category={c} sub={sub} stats={subStats.get(sub.id)} />
                          ))}
                        </ul>
                        <div className="mt-2 flex gap-2">
                          <Input value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSub(c.id)} placeholder={`Add a ${c.name} subcategory`} className="h-9 text-xs" />
                          <Button size="sm" icon={Plus} onClick={() => addSub(c.id)} className="h-9">
                            Add
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </Card>
            </motion.div>
          )
        })}
      </div>
      {dialog && <CategoryDialog open onClose={() => setDialog(null)} category={dialog.category} />}
      <DeleteCategoryDialog category={toDelete} onClose={() => setToDelete(null)} />
    </div>
  )
}
