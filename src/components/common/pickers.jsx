import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, Plus, UserPlus, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { addMonths, format, startOfMonth } from '../../utils/date'
import { nameKey, normalizeName } from '../../utils/id'
import { Button, cx, Select } from './ui'

const MONTHS = Array.from({ length: 12 }, (_, i) => format(new Date(2000, i, 1), 'MMMM'))

/** Month navigator: ‹ Month Year ›. Never moves into future months unless allowFuture. */
export function MonthPicker({ value, onChange, allowFuture = false, minYear = 2015, className }) {
  const now = startOfMonth(new Date())
  const atMax = !allowFuture && startOfMonth(value) >= now
  const years = []
  for (let y = now.getFullYear(); y >= minYear; y -= 1) years.push(y)
  const set = (y, m) => {
    let d = new Date(y, m, 1)
    if (!allowFuture && d > now) d = now
    onChange(d)
  }
  return (
    <div className={cx('inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-card', className)}>
      <Button variant="ghost" size="iconSm" icon={ChevronLeft} onClick={() => onChange(addMonths(value, -1))} aria-label="Previous month" />
      <select aria-label="Month" value={value.getMonth()} onChange={(e) => set(value.getFullYear(), Number(e.target.value))} className="cursor-pointer bg-transparent text-sm font-bold text-ink focus:outline-none">
        {MONTHS.map((m, i) => (
          <option key={m} value={i} disabled={!allowFuture && value.getFullYear() === now.getFullYear() && i > now.getMonth()}>
            {m}
          </option>
        ))}
      </select>
      <select aria-label="Year" value={value.getFullYear()} onChange={(e) => set(Number(e.target.value), value.getMonth())} className="cursor-pointer bg-transparent text-sm font-bold text-ink focus:outline-none">
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <Button variant="ghost" size="iconSm" icon={ChevronRight} onClick={() => onChange(addMonths(value, 1))} disabled={atMax} aria-label="Next month" />
    </div>
  )
}

export function YearPicker({ value, onChange, years, className }) {
  const now = new Date().getFullYear()
  const idx = years.indexOf(value)
  return (
    <div className={cx('inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-card', className)}>
      <Button variant="ghost" size="iconSm" icon={ChevronLeft} onClick={() => onChange(value - 1)} disabled={value <= Math.min(...years)} aria-label="Previous year" />
      <select aria-label="Year" value={value} onChange={(e) => onChange(Number(e.target.value))} className="cursor-pointer bg-transparent px-1 text-sm font-bold text-ink focus:outline-none">
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <Button variant="ghost" size="iconSm" icon={ChevronRight} onClick={() => onChange(value + 1)} disabled={value >= now || idx === 0} aria-label="Next year" />
    </div>
  )
}

/**
 * Multi-select chips for people. Pick existing people or type a new name and press Enter.
 * value: [{ key, id?, name }]
 */
export function PeoplePicker({ people, value, onChange, placeholder = 'Add people (type a name)…', invalid }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef(null)
  const selectedKeys = new Set(value.map((v) => (v.id ? v.id : `new:${nameKey(v.name)}`)))
  const selectedNames = new Set(value.map((v) => nameKey(v.name)))
  const q = nameKey(query)
  const suggestions = useMemo(() => people.filter((p) => !selectedKeys.has(p.id) && (!q || nameKey(p.name).includes(q))).slice(0, 8), [people, q, value]) // eslint-disable-line react-hooks/exhaustive-deps
  const exact = people.find((p) => nameKey(p.name) === q)
  const canCreate = q && !exact && !selectedNames.has(q)

  const add = (entry) => {
    if (selectedNames.has(nameKey(entry.name))) return
    onChange([...value, { key: entry.id || `new:${nameKey(entry.name)}`, ...entry }])
    setQuery('')
    inputRef.current?.focus()
  }
  const remove = (key) => onChange(value.filter((v) => v.key !== key))
  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      if (!query.trim()) return
      e.preventDefault()
      if (exact) add({ id: exact.id, name: exact.name })
      else if (suggestions.length === 1 && !canCreate) add({ id: suggestions[0].id, name: suggestions[0].name })
      else if (canCreate) add({ name: normalizeName(query) })
    } else if (e.key === 'Backspace' && !query && value.length) remove(value[value.length - 1].key)
  }

  return (
    <div className="relative">
      <div onClick={() => inputRef.current?.focus()} className={cx('flex min-h-10 cursor-text flex-wrap items-center gap-1.5 rounded-xl border bg-surface px-2 py-1.5 transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15', invalid ? 'border-danger' : 'border-line')}>
        <AnimatePresence initial={false}>
          {value.map((v) => (
            <motion.span key={v.key} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="inline-flex items-center gap-1 rounded-lg bg-brand-soft py-0.5 pr-1 pl-2 text-xs font-semibold text-brand-ink">
              {!v.id && <span title="New person" className="text-[10px] opacity-70">NEW</span>}
              {v.name}
              <button type="button" onClick={() => remove(v.key)} className="rounded p-0.5 hover:bg-black/10" aria-label={`Remove ${v.name}`}>
                <X className="h-3 w-3" />
              </button>
            </motion.span>
          ))}
        </AnimatePresence>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          placeholder={value.length ? '' : placeholder}
          aria-label="Add people"
          className="h-7 min-w-[120px] flex-1 bg-transparent px-1 text-sm text-ink placeholder:text-muted/70 focus:outline-none"
        />
      </div>
      <AnimatePresence>
        {open && (suggestions.length > 0 || canCreate) && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute z-30 mt-1.5 max-h-60 w-full overflow-auto rounded-xl border border-line bg-surface p-1 shadow-pop" role="listbox">
            {suggestions.map((p) => (
              <li key={p.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add({ id: p.id, name: p.name })} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-ink hover:bg-surface-2">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-surface-2 text-[11px] font-bold text-ink-2">{p.name[0]?.toUpperCase()}</span>
                  {p.name}
                </button>
              </li>
            ))}
            {canCreate && (
              <li>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add({ name: normalizeName(query) })} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-brand hover:bg-surface-2">
                  <UserPlus className="h-4 w-4" /> Add “{normalizeName(query)}” as a new person
                </button>
              </li>
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

/**
 * Subcategory select with inline "create new". onCreate(name) must return the new subcategory.
 */
export function SubcategoryPicker({ category, value, onChange, onCreate, disabled }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const subs = category?.subcategories || []
  const save = async () => {
    if (!name.trim()) return
    setBusy(true)
    try {
      const sub = await onCreate(name)
      if (sub) {
        onChange(sub.id)
        setAdding(false)
        setName('')
      }
    } finally {
      setBusy(false)
    }
  }
  if (adding)
    return (
      <div className="flex gap-2">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              save()
            }
            if (e.key === 'Escape') {
              e.stopPropagation()
              setAdding(false)
            }
          }}
          placeholder={`New ${category?.name ?? ''} subcategory`}
          aria-label="New subcategory name"
          className="h-10 min-w-0 flex-1 rounded-xl border border-brand bg-surface px-3.5 text-sm text-ink ring-4 ring-brand/15 focus:outline-none"
        />
        <Button size="icon" icon={Check} onClick={save} loading={busy} aria-label="Save subcategory" />
        <Button size="icon" variant="secondary" icon={X} onClick={() => setAdding(false)} aria-label="Cancel" />
      </div>
    )
  return (
    <div className="flex gap-2">
      <Select value={value || ''} onChange={(e) => onChange(e.target.value || null)} disabled={disabled || !category} className="min-w-0 flex-1" aria-label="Subcategory">
        <option value="">{category ? (subs.length ? 'None' : 'No subcategories yet') : 'Pick a category first'}</option>
        {subs.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
      <Button variant="secondary" size="icon" icon={Plus} onClick={() => setAdding(true)} disabled={disabled || !category} aria-label="Add subcategory" title="Add a new subcategory" />
    </div>
  )
}

export function Pagination({ page, pageCount, onPage, className }) {
  if (pageCount <= 1) return null
  const pages = []
  const push = (p) => pages.push(p)
  for (let p = 1; p <= pageCount; p += 1) {
    if (p === 1 || p === pageCount || Math.abs(p - page) <= 1) push(p)
    else if (pages[pages.length - 1] !== '…') push('…')
  }
  return (
    <nav className={cx('flex items-center gap-1', className)} aria-label="Pagination">
      <Button variant="ghost" size="iconSm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page" />
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`e${i}`} className="px-1 text-xs text-muted">
            …
          </span>
        ) : (
          <button key={p} type="button" onClick={() => onPage(p)} aria-current={p === page ? 'page' : undefined} className={cx('h-8 min-w-8 rounded-lg px-2 text-xs font-bold tabular transition', p === page ? 'bg-ink text-canvas' : 'text-ink-2 hover:bg-surface-2')}>
            {p}
          </button>
        ),
      )}
      <Button variant="ghost" size="iconSm" icon={ChevronRight} disabled={page >= pageCount} onClick={() => onPage(page + 1)} aria-label="Next page" />
    </nav>
  )
}
