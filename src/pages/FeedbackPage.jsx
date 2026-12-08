import { AnimatePresence, motion } from 'framer-motion'
import { Bug, CheckCircle2, CircleHelp, ImagePlus, Lightbulb, Loader2, MessageSquare, MessageSquareHeart, Reply, Send, Smartphone, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog, Modal } from '../components/common/Modal'
import { Badge, Button, Card, cx, EmptyState, Field, PageHeader, Segmented, Select, Skeleton, Textarea, Toggle } from '../components/common/ui'
import { APP_VERSION } from '../constants'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { getServices } from '../services'
import { NAV_GROUPS } from '../routes/nav'
import { formatBytes, MAX_FEEDBACK_PHOTOS, preparePhoto } from '../utils/image'

const CATEGORIES = [
  { value: 'bug', label: "Something's broken", short: 'Problem', icon: Bug, tone: 'danger' },
  { value: 'idea', label: 'Suggestion', short: 'Suggestion', icon: Lightbulb, tone: 'owed' },
  { value: 'question', label: 'Question', short: 'Question', icon: CircleHelp, tone: 'brand' },
  { value: 'other', label: 'Something else', short: 'Other', icon: MessageSquare, tone: 'neutral' },
]
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.value, c]))
const STATUS = { new: { label: 'Received', tone: 'neutral' }, in_review: { label: 'Looking into it', tone: 'owed' }, resolved: { label: 'Resolved', tone: 'success' } }
const SCREENS = NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.to !== '/feedback')
const MAX_MESSAGE = 4000

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')

// ------------------------------------------------------------------ photos --

const photoCache = new Map() // "feedbackId/photoId" → object URL (kept for the session)

function useFeedbackPhoto(feedbackId, photoId) {
  const services = getServices()
  const key = `${feedbackId}/${photoId}`
  const [url, setUrl] = useState(() => photoCache.get(key) || null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (photoCache.has(key)) return
    let alive = true
    services.feedback
      .photo(feedbackId, photoId)
      .then((blob) => {
        const u = URL.createObjectURL(blob)
        photoCache.set(key, u)
        if (alive) setUrl(u)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [key, feedbackId, photoId, services])
  return { url, failed }
}

export function PhotoThumb({ feedbackId, photo, onOpen }) {
  const { url, failed } = useFeedbackPhoto(feedbackId, photo.id)
  return (
    <button type="button" onClick={() => url && onOpen(url)} className="relative aspect-square overflow-hidden rounded-xl border border-line bg-surface-2" aria-label="Open photo">
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span className="grid h-full w-full place-items-center text-[11px] text-muted">{failed ? 'Unavailable' : <Loader2 className="h-4 w-4 animate-spin" />}</span>
      )}
    </button>
  )
}

export function Lightbox({ src, onClose }) {
  return (
    <Modal open={!!src} onClose={onClose} title="Photo" size="xl">
      {src && <img src={src} alt="Attached photo" className="mx-auto max-h-[70vh] w-auto max-w-full rounded-xl object-contain" />}
    </Modal>
  )
}

// -------------------------------------------------------------------- form --

function FeedbackForm({ onSent }) {
  const { services } = useData()
  const [params] = useSearchParams()
  const fromScreen = SCREENS.some((s) => s.to === params.get('from')) ? params.get('from') : ''
  const blank = { category: '', message: '', page: fromScreen, includeDevice: true }
  const [form, setForm] = useState(blank)
  const [photos, setPhotos] = useState([])
  const [processing, setProcessing] = useState(0)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const fileRef = useRef(null)

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || [])
    if (!files.length) return
    const room = MAX_FEEDBACK_PHOTOS - photos.length
    if (files.length > room) toast.warning(`You can attach up to ${MAX_FEEDBACK_PHOTOS} photos${room > 0 ? ` — adding the first ${room}` : ''}.`)
    const take = files.slice(0, Math.max(0, room))
    setProcessing((n) => n + take.length)
    for (const f of take) {
      try {
        const p = await preparePhoto(f)
        setPhotos((list) => (list.length < MAX_FEEDBACK_PHOTOS ? [...list, { ...p, key: `${Date.now()}-${Math.random()}` }] : list))
      } catch (err) {
        toast.error(err.message)
      } finally {
        setProcessing((n) => n - 1)
      }
    }
    setErrors((e) => ({ ...e, photos: undefined }))
  }

  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.category) errs.category = 'Choose what this is about.'
    const len = form.message.trim().length
    if (len < 10) errs.message = 'Please write at least 10 characters so we understand the problem.'
    else if (len > MAX_MESSAGE) errs.message = `Please keep it under ${MAX_MESSAGE.toLocaleString('en-IN')} characters.`
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await services.feedback.create({
        category: form.category,
        message: form.message,
        page: form.page || null,
        includeDevice: form.includeDevice,
        appVersion: APP_VERSION,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        photos: photos.map((p) => p.dataUrl),
      })
      setForm({ ...blank, page: '' })
      setPhotos([])
      setSent(true)
      onSent?.()
    } catch (err) {
      if (err.errors) {
        const photoErr = Object.entries(err.errors).find(([k]) => k.startsWith('photos'))
        setErrors({ ...err.errors, photos: photoErr?.[1] })
      } else toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <Card className="flex flex-col items-center gap-3 p-6 text-center sm:p-8">
        <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="grid h-14 w-14 place-items-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="h-7 w-7" />
        </motion.span>
        <h2 className="text-lg font-extrabold text-ink">Thanks — feedback sent</h2>
        <p className="max-w-sm text-sm text-muted">We read every message. You can follow its status and any reply under “My feedback”.</p>
        <Button variant="secondary" onClick={() => setSent(false)} className="mt-1 w-full sm:w-auto">
          Send more feedback
        </Button>
      </Card>
    )
  }

  const remaining = MAX_FEEDBACK_PHOTOS - photos.length - processing
  return (
    <Card className="p-4 sm:p-6">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink">
            What's it about? <span className="text-danger">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Feedback type">
            {CATEGORIES.map((c) => {
              const active = form.category === c.value
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setForm({ ...form, category: c.value })
                    setErrors({ ...errors, category: undefined })
                  }}
                  className={cx(
                    'flex min-h-[3.25rem] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition',
                    active ? 'border-brand bg-brand-soft text-brand-ink ring-1 ring-brand' : 'border-line text-ink-2 hover:border-line-strong',
                  )}
                >
                  <c.icon className={cx('h-5 w-5 shrink-0', active ? 'text-brand' : 'text-muted')} />
                  <span className="leading-tight">{c.label}</span>
                </button>
              )
            })}
          </div>
          {errors.category && <p className="mt-1.5 text-xs font-medium text-danger">{errors.category}</p>}
        </fieldset>

        <Field label="Tell us more" required error={errors.message} hint={`${form.message.trim().length.toLocaleString('en-IN')} / ${MAX_MESSAGE.toLocaleString('en-IN')}`}>
          <Textarea
            rows={5}
            value={form.message}
            maxLength={MAX_MESSAGE + 200}
            onChange={(e) => {
              setForm({ ...form, message: e.target.value })
              if (errors.message) setErrors({ ...errors, message: undefined })
            }}
            placeholder={form.category === 'bug' ? 'What happened? What did you expect? Steps to repeat it help a lot.' : 'Write your feedback here…'}
            invalid={!!errors.message}
          />
        </Field>

        <Field label="Which screen? (optional)">
          <Select value={form.page} onChange={(e) => setForm({ ...form, page: e.target.value })}>
            <option value="">Not sure / whole app</option>
            {SCREENS.map((s) => (
              <option key={s.to} value={s.to}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>

        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-ink">Photos or screenshots (optional)</p>
            <p className="text-xs text-muted">
              {photos.length}/{MAX_FEEDBACK_PHOTOS}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            <AnimatePresence initial={false}>
              {photos.map((p, i) => (
                <motion.div
                  key={p.key}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="relative aspect-square overflow-hidden rounded-xl border border-line bg-surface-2"
                >
                  <img src={p.dataUrl} alt={`Attachment ${i + 1}`} className="h-full w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-1.5 pt-4 pb-1 text-[10px] font-semibold text-white">{formatBytes(p.size)}</span>
                  <button
                    type="button"
                    onClick={() => setPhotos((list) => list.filter((x) => x.key !== p.key))}
                    className="absolute top-1 right-1 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/75"
                    aria-label={`Remove photo ${i + 1}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </motion.div>
              ))}
              {Array.from({ length: processing }).map((_, i) => (
                <div key={`p${i}`} className="grid aspect-square place-items-center rounded-xl border border-dashed border-line-strong bg-surface-2 text-muted">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ))}
            </AnimatePresence>
            {remaining > 0 && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong text-muted transition hover:border-brand hover:text-brand"
              >
                <ImagePlus className="h-6 w-6" />
                <span className="text-xs font-semibold">Add photo</span>
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose photos to attach"
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <p className="mt-1.5 text-xs text-muted">Up to {MAX_FEEDBACK_PHOTOS} photos. They're resized before sending and location data inside photos is removed.</p>
          {errors.photos && <p className="mt-1 text-xs font-medium text-danger">{errors.photos}</p>}
        </div>

        <div className="rounded-xl bg-surface-2/70 p-3">
          <Toggle
            checked={form.includeDevice}
            onChange={(v) => setForm({ ...form, includeDevice: v })}
            label="Include device details"
            description="Screen size, browser and app version — helps fix layout problems."
          />
        </div>

        <Button type="submit" icon={Send} loading={busy} disabled={processing > 0} className="w-full justify-center sm:w-auto sm:self-end">
          {busy ? 'Sending…' : 'Send feedback'}
        </Button>
      </form>
    </Card>
  )
}

// ----------------------------------------------------------- feedback card --

function FeedbackCard({ item, onOpenPhoto, onDelete, admin, onUpdated }) {
  const { services } = useData()
  const cat = CAT[item.category] || CAT.other
  const st = STATUS[item.status] || STATUS.new
  const [expanded, setExpanded] = useState(false)
  const [reply, setReply] = useState(item.reply || '')
  const [status, setStatus] = useState(item.status)
  const [saving, setSaving] = useState(false)
  const long = item.message.length > 280 || item.message.split('\n').length > 5
  const dirty = admin && (reply.trim() !== (item.reply || '') || status !== item.status)

  const save = async () => {
    setSaving(true)
    try {
      const updated = await services.feedback.update(item.id, { status, reply })
      onUpdated?.(updated)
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
        <Badge tone={cat.tone} icon={cat.icon}>
          {cat.short}
        </Badge>
        <Badge tone={st.tone}>{st.label}</Badge>
        <span className="ml-auto text-xs text-muted">{when(item.createdAt)}</span>
      </div>

      {admin && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="font-bold text-ink">{item.author?.name}</span>
          <span>@{item.author?.username}</span>
          {item.device?.viewport && (
            <span className="inline-flex items-center gap-1">
              <Smartphone className="h-3.5 w-3.5" /> {item.device.viewport}
              {item.device.appVersion ? ` · v${item.device.appVersion}` : ''}
            </span>
          )}
        </div>
      )}

      <div>
        <p className={cx('text-sm break-words whitespace-pre-wrap text-ink', !expanded && long && 'line-clamp-5')}>{item.message}</p>
        {long && (
          <button type="button" onClick={() => setExpanded((v) => !v)} className="tap-link mt-1 text-xs font-semibold text-brand">
            {expanded ? 'Show less' : 'Show more'}
          </button>
        )}
      </div>

      {item.page && <p className="text-xs text-muted">Screen: {SCREENS.find((s) => s.to === item.page)?.label || item.page}</p>}
      {admin && item.device?.userAgent && <p className="text-[11px] break-all text-muted">{item.device.userAgent}</p>}

      {item.attachments.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {item.attachments.map((p) => (
            <PhotoThumb key={p.id} feedbackId={item.id} photo={p} onOpen={onOpenPhoto} />
          ))}
        </div>
      )}

      {!admin && item.reply && (
        <div className="rounded-xl border border-brand/30 bg-brand-soft/60 p-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-brand-ink">
            <Reply className="h-3.5 w-3.5 shrink-0" /> Reply from the Kharcha team
          </p>
          {item.repliedAt && <p className="mt-0.5 mb-1.5 text-[11px] text-muted">{when(item.repliedAt)}</p>}
          <p className="text-sm whitespace-pre-wrap text-ink">{item.reply}</p>
        </div>
      )}

      {admin ? (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <Segmented
            size="sm"
            ariaLabel="Status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'new', label: 'Received' },
              { value: 'in_review', label: 'Looking into it' },
              { value: 'resolved', label: 'Resolved' },
            ]}
          />
          <Field label="Reply (the user sees this)">
            <Textarea rows={2} value={reply} maxLength={2000} onChange={(e) => setReply(e.target.value)} placeholder="Optional reply…" />
          </Field>
          <Button size="sm" onClick={save} loading={saving} disabled={!dirty} className="w-full justify-center sm:w-auto sm:self-end">
            Save
          </Button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" icon={Trash2} className="text-danger" onClick={() => onDelete(item)}>
            Delete
          </Button>
        </div>
      )}
    </Card>
  )
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-36 rounded-2xl" />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- my list --

function MyFeedback({ version }) {
  const { services } = useData()
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [photo, setPhoto] = useState(null)
  const [toDelete, setToDelete] = useState(null)

  const load = useCallback(() => {
    setError(null)
    services.feedback
      .list()
      .then(setItems)
      .catch((err) => setError(err.message))
  }, [services])
  useEffect(load, [load, version])

  if (error)
    return (
      <Card className="p-6 text-center">
        <p className="text-sm text-muted">{error}</p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={load}>
          Try again
        </Button>
      </Card>
    )
  if (!items) return <ListSkeleton />
  if (!items.length) return <EmptyState icon={MessageSquareHeart} title="No feedback yet" description="Anything you send appears here, along with its status and any reply." />

  return (
    <div className="flex flex-col gap-3">
      {items.map((it) => (
        <FeedbackCard key={it.id} item={it} onOpenPhoto={setPhoto} onDelete={setToDelete} />
      ))}
      <Lightbox src={photo} onClose={() => setPhoto(null)} />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this feedback?"
        message="It and its photos are removed permanently."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await services.feedback.remove(toDelete.id)
            setItems((list) => list.filter((x) => x.id !== toDelete.id))
            toast.success('Feedback deleted')
          } catch (err) {
            toast.error(err.message)
          }
        }}
      />
    </div>
  )
}

// -------------------------------------------------------------------- page --

export default function FeedbackPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState('send')
  const [version, setVersion] = useState(0)
  const tabs = [
    { value: 'send', label: 'Send feedback' },
    { value: 'mine', label: 'My feedback' },
  ]
  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader title="Feedback" description="Found a problem, have an idea, or a question? Tell us — screenshots help a lot." />
      <div className="flex flex-col gap-5">
        <Segmented ariaLabel="Feedback sections" value={tab} onChange={setTab} options={tabs} className="w-full sm:w-auto sm:self-start" />
        {tab === 'send' && <FeedbackForm onSent={() => setVersion((v) => v + 1)} />}
        {tab === 'mine' && <MyFeedback version={version} />}
        {user?.isAdmin && (
          <Link to="/admin-panel/feedback" className="rounded-xl bg-surface-2 px-3 py-2.5 text-center text-xs font-semibold text-ink-2 hover:text-ink">
            You're staff — manage everyone's feedback in the admin panel →
          </Link>
        )}
      </div>
    </div>
  )
}
