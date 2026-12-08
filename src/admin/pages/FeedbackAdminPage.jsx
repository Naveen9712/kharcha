import { Search, Smartphone, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '../../components/common/Modal'
import { Badge, Button, Card, cx, Field, Input, Segmented, Select, Textarea } from '../../components/common/ui'
import { Lightbox, PhotoThumb } from '../../pages/FeedbackPage'
import { useAdmin, useAdminData } from '../AdminContext'
import { ago, fmtDateTime } from '../format'
import { AdminHeader, Avatar, ErrorBox, LoadingBlocks, PagerRow } from '../ui'

const CAT = { bug: ['Problem', 'danger'], idea: ['Suggestion', 'owed'], question: ['Question', 'brand'], other: ['Other', 'neutral'] }
const STATUS = { new: ['New', 'danger'], in_review: ['In review', 'owed'], resolved: ['Resolved', 'success'] }
const PER_PAGE = 15

function Item({ item, onSaved, onDelete, onPhoto, canDelete }) {
  const { api } = useAdmin()
  const [status, setStatus] = useState(item.status)
  const [reply, setReply] = useState(item.reply || '')
  const [saving, setSaving] = useState(false)
  const dirty = status !== item.status || reply.trim() !== (item.reply || '')
  const save = async () => {
    setSaving(true)
    try {
      onSaved(await api.updateFeedback(item.id, { status, reply }))
      toast.success('Feedback updated')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link to={`/admin-panel/users/${item.author?.id}`} className="group flex min-w-0 flex-1 items-center gap-2.5">
          <Avatar name={item.author?.name} size="sm" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-ink group-hover:text-brand">{item.author?.name}</span>
            <span className="block truncate text-xs text-muted">
              @{item.author?.username} · <span title={fmtDateTime(item.createdAt)}>{ago(item.createdAt)}</span>
            </span>
          </span>
        </Link>
        <Badge tone={CAT[item.category]?.[1]}>{CAT[item.category]?.[0]}</Badge>
        <Badge tone={STATUS[item.status]?.[1]}>{STATUS[item.status]?.[0]}</Badge>
      </div>
      <p className="text-sm break-words whitespace-pre-wrap text-ink">{item.message}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {item.page && <span>Screen: {item.page}</span>}
        {item.device?.viewport && (
          <span className="inline-flex items-center gap-1">
            <Smartphone className="h-3.5 w-3.5" /> {item.device.viewport}
            {item.device.appVersion ? ` · v${item.device.appVersion}` : ''}
          </span>
        )}
      </div>
      {item.device?.userAgent && <p className="text-[11px] break-all text-muted">{item.device.userAgent}</p>}
      {item.attachments.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
          {item.attachments.map((p) => (
            <PhotoThumb key={p.id} feedbackId={item.id} photo={p} onOpen={onPhoto} />
          ))}
        </div>
      )}
      <div className="flex flex-col gap-3 border-t border-line pt-3">
        <Segmented
          size="sm"
          ariaLabel="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'new', label: 'New' },
            { value: 'in_review', label: 'In review' },
            { value: 'resolved', label: 'Resolved' },
          ]}
        />
        <Field label="Reply (the user sees this under My feedback)">
          <Textarea rows={2} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Optional reply…" />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {canDelete ? (
            <Button variant="ghost" size="sm" icon={Trash2} className="text-danger" onClick={() => onDelete(item)}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button size="sm" onClick={save} loading={saving} disabled={!dirty}>
            Save
          </Button>
        </div>
      </div>
    </Card>
  )
}

export default function FeedbackAdminPage() {
  const { api, can } = useAdmin()
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') || 'new'
  const category = sp.get('category') || ''
  const user = sp.get('user') || ''
  const [q, setQ] = useState(sp.get('q') || '')
  const [page, setPage] = useState(1)
  const [photo, setPhoto] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const set = (patch) => {
    setPage(1)
    setSp(Object.fromEntries(Object.entries({ status, category, user, q, ...patch }).filter(([, v]) => v)), { replace: true })
  }
  useEffect(() => {
    const t = setTimeout(() => q !== (sp.get('q') || '') && set({ q }), 300)
    return () => clearTimeout(t)
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps
  const query = sp.get('q') || ''
  const { data, error, reload, setData } = useAdminData(() => api.feedback({ status: status === 'all' ? '' : status, category, user, q: query }), [status, category, user, query])
  const items = useMemo(() => data?.items || [], [data])
  const pages = Math.max(1, Math.ceil(items.length / PER_PAGE))
  const shown = items.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  const counts = data?.counts || {}

  return (
    <div className="flex flex-col gap-4">
      <AdminHeader title="Feedback" description="Messages and photos sent from the in-app feedback form" />
      <Card className="flex flex-col gap-3 p-3 sm:p-4">
        <Segmented
          ariaLabel="Status"
          value={status}
          onChange={(v) => set({ status: v })}
          options={[
            { value: 'new', label: `New${counts.new ? ` (${counts.new})` : ''}` },
            { value: 'in_review', label: `In review${counts.in_review ? ` (${counts.in_review})` : ''}` },
            { value: 'resolved', label: 'Resolved' },
            { value: 'all', label: 'All' },
          ]}
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input aria-label="Search feedback" placeholder="Search message, name or username" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <Select aria-label="Category" value={category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">All types</option>
            <option value="bug">Problems</option>
            <option value="idea">Suggestions</option>
            <option value="question">Questions</option>
            <option value="other">Other</option>
          </Select>
        </div>
        {user && (
          <p className="text-xs text-muted">
            Showing one user's feedback ·{' '}
            <button type="button" className="tap-link font-semibold text-brand" onClick={() => set({ user: '' })}>
              show everyone
            </button>
          </p>
        )}
      </Card>

      {error && !data ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingBlocks rows={3} />
      ) : !items.length ? (
        <Card className="p-8 text-center text-sm text-muted">No feedback here.</Card>
      ) : (
        <div className={cx('flex flex-col gap-3')}>
          {shown.map((it) => (
            <Item
              key={it.id}
              item={it}
              onPhoto={setPhoto}
              canDelete={can('manageUsers')}
              onDelete={setToDelete}
              onSaved={(u) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === u.id ? u : x)) }))}
            />
          ))}
          <PagerRow page={page} pages={pages} total={items.length} perPage={PER_PAGE} onPage={(p) => (setPage(p), window.scrollTo({ top: 0 }))} />
        </div>
      )}
      <Lightbox src={photo} onClose={() => setPhoto(null)} />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this feedback?"
        message="The message and its photos are removed permanently, also from the user's “My feedback”."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await api.deleteFeedback(toDelete.id)
            setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== toDelete.id) }))
            toast.success('Feedback deleted')
          } catch (err) {
            toast.error(err.message)
            throw err
          }
        }}
      />
    </div>
  )
}
