import { AnimatePresence, motion } from 'framer-motion'
import { Activity, ArrowLeft, FileClock, LayoutDashboard, Lock, LogOut, Menu, MessageSquareHeart, ServerCog, ShieldCheck, UserMinus, Users, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, Button, Card, cx, Field, Input } from '../components/common/ui'
import { useAuth } from '../context/AuthContext'
import { ForcePasswordChange } from '../pages/ForcePasswordChange'
import { getServices } from '../services'
import { AdminProvider, useAdmin } from './AdminContext'
import { ROLE_LABEL, ROLE_TONE } from './format'
import { Avatar, LoadingBlocks } from './ui'

const OverviewPage = lazy(() => import('./pages/OverviewPage'))
const UsersPage = lazy(() => import('./pages/UsersPage'))
const UserDetailPage = lazy(() => import('./pages/UserDetailPage'))
const ActivityPage = lazy(() => import('./pages/ActivityPage'))
const FeedbackAdminPage = lazy(() => import('./pages/FeedbackAdminPage'))
const DeletedPage = lazy(() => import('./pages/DeletedPage'))
const AuditPage = lazy(() => import('./pages/AuditPage'))
const SystemPage = lazy(() => import('./pages/SystemPage'))
const TeamPage = lazy(() => import('./pages/TeamPage'))

const NAV = [
  { to: '/admin-panel', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin-panel/users', label: 'Users', icon: Users },
  { to: '/admin-panel/activity', label: 'Activity', icon: Activity },
  { to: '/admin-panel/feedback', label: 'Feedback', icon: MessageSquareHeart, perm: 'manageFeedback', badge: 'feedback' },
  { to: '/admin-panel/deleted', label: 'Deleted accounts', icon: UserMinus },
  { to: '/admin-panel/team', label: 'Team & roles', icon: ShieldCheck },
  { to: '/admin-panel/audit', label: 'Audit log', icon: FileClock, perm: 'auditLog' },
  { to: '/admin-panel/system', label: 'System', icon: ServerCog, perm: 'system' },
]

function Shell({ children }) {
  return <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">{children}</div>
}

function Brand({ compact }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink text-canvas">
        <ShieldCheck className="h-5 w-5" />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-sm font-extrabold text-ink">Kharcha Admin</span>
          <span className="block text-[11px] text-muted">Control panel</span>
        </span>
      )}
    </div>
  )
}

// ----------------------------------------------------------------- login --

function AdminLogin() {
  const { login } = useAuth()
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (!form.username.trim() || !form.password) return setError('Enter your username and password.')
    setBusy(true)
    setError(null)
    try {
      const res = await login(form.username.trim(), form.password)
      // Logging in here also confirms the admin session (no second password prompt).
      if (res.user?.isAdmin && !res.user?.mustChangePassword)
        await getServices()
          .admin.elevate(form.password)
          .catch(() => {})
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Shell>
      <Card className="w-full max-w-sm p-6 sm:p-7">
        <Brand />
        <h1 className="mt-6 text-xl font-extrabold text-ink">Sign in to the admin panel</h1>
        <p className="mt-1 text-sm text-muted">Only accounts with an admin role can open it.</p>
        <form onSubmit={submit} className="mt-5 flex flex-col gap-4" noValidate>
          <Field label="Username">
            <Input id="admin-username" autoComplete="username" autoCapitalize="none" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </Field>
          <Field label="Password">
            <Input id="admin-password" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          {error && (
            <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <Button type="submit" loading={busy} className="w-full justify-center">
            Sign in
          </Button>
        </form>
        <Link to="/" className="mt-5 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Kharcha
        </Link>
      </Card>
    </Shell>
  )
}

function AccessDenied() {
  const { user, logout } = useAuth()
  return (
    <Shell>
      <Card className="w-full max-w-sm p-6 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-danger-soft text-danger">
          <Lock className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-lg font-extrabold text-ink">No admin access</h1>
        <p className="mt-1 text-sm text-muted">@{user?.username} is a regular account. Ask an owner to give you a role, or sign in with an admin account.</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button onClick={logout} variant="secondary" className="justify-center">
            Sign in with another account
          </Button>
          <Link to="/" className="py-2 text-xs font-semibold text-muted hover:text-ink">
            Back to Kharcha
          </Link>
        </div>
      </Card>
    </Shell>
  )
}

function LockScreen() {
  const { user, logout } = useAuth()
  const { elevate, info } = useAdmin()
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await elevate(password)
    } catch (err) {
      setError(err.errors?.password || err.message)
      setBusy(false)
    }
  }
  return (
    <Shell>
      <Card className="w-full max-w-sm p-6 sm:p-7">
        <Brand />
        <div className="mt-6 flex items-center gap-3">
          <Avatar name={user?.name} />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">{user?.name}</p>
            <p className="text-xs text-muted">@{user?.username}</p>
          </div>
          {info?.role && (
            <Badge tone={ROLE_TONE[info.role]} className="ml-auto">
              {ROLE_LABEL[info.role]}
            </Badge>
          )}
        </div>
        <h1 className="mt-5 text-lg font-extrabold text-ink">Confirm it's you</h1>
        <p className="mt-1 text-sm text-muted">For security, the admin panel asks for your password again after {info?.sessionMinutes ?? 30} minutes without activity.</p>
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3" noValidate>
          <Field label="Password" error={error}>
            <Input id="admin-confirm-password" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} invalid={!!error} />
          </Field>
          <Button type="submit" icon={ShieldCheck} loading={busy} disabled={!password} className="w-full justify-center">
            Unlock admin panel
          </Button>
        </form>
        <div className="mt-4 flex items-center justify-between text-xs font-semibold text-muted">
          <Link to="/" className="hover:text-ink">
            Back to Kharcha
          </Link>
          <button type="button" onClick={logout} className="hover:text-danger">
            Log out
          </button>
        </div>
      </Card>
    </Shell>
  )
}

// ---------------------------------------------------------------- layout --

function SideNav({ onNavigate }) {
  const { can, info } = useAdmin()
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Admin sections">
      {NAV.filter((n) => !n.perm || can(n.perm)).map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition', isActive ? 'bg-ink text-canvas' : 'text-ink-2 hover:bg-surface-2 hover:text-ink')
          }
        >
          <n.icon className="h-4 w-4 shrink-0" />
          <span className="flex-1">{n.label}</span>
          {n.badge === 'feedback' && info?.newFeedback > 0 && <span className="rounded-full bg-danger px-1.5 text-[10px] font-bold text-white">{info.newFeedback}</span>}
        </NavLink>
      ))}
    </nav>
  )
}

function SideFooter() {
  const { user, logout } = useAuth()
  const { info, lock } = useAdmin()
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex items-center gap-2.5 px-1">
        <Avatar name={user?.name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-ink">{user?.name}</p>
          <p className="truncate text-[11px] text-muted">
            @{user?.username} · {ROLE_LABEL[info?.role]}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <Link to="/" className="flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold text-ink-2 hover:bg-surface-2" title="Back to the app">
          <ArrowLeft className="h-4 w-4" /> App
        </Link>
        <button type="button" onClick={lock} className="flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold text-ink-2 hover:bg-surface-2" title="Lock the admin panel">
          <Lock className="h-4 w-4" /> Lock
        </button>
        <button type="button" onClick={logout} className="flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold text-danger hover:bg-danger-soft" title="Log out">
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
    </div>
  )
}

function AdminLayout() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const { lock } = useAdmin()
  const current = NAV.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to))) || NAV[0]
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])
  useEffect(() => {
    document.title = `${current.label} · Kharcha Admin`
    return () => {
      document.title = 'Kharcha'
    }
  }, [current.label])
  return (
    <div className="min-h-dvh bg-canvas">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-6 border-r border-line bg-surface p-4 lg:flex">
        <Brand />
        <div className="flex-1 overflow-y-auto">
          <SideNav />
        </div>
        <SideFooter />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-[18rem] max-w-[85vw] flex-col gap-5 bg-surface p-4 shadow-pop lg:hidden"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
              role="dialog"
              aria-label="Admin menu"
            >
              <div className="flex items-center justify-between">
                <Brand />
                <Button variant="ghost" size="icon" icon={X} onClick={() => setOpen(false)} aria-label="Close menu" />
              </div>
              <div className="flex-1 overflow-y-auto">
                <SideNav onNavigate={() => setOpen(false)} />
              </div>
              <SideFooter />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-canvas/85 px-3 backdrop-blur sm:px-5 lg:hidden">
          <Button variant="ghost" size="icon" icon={Menu} onClick={() => setOpen(true)} aria-label="Open admin menu" />
          <div className="min-w-0 flex-1">
            <Brand />
          </div>
          <Button variant="ghost" size="icon" icon={Lock} onClick={lock} aria-label="Lock admin panel" />
        </header>
        <main className="mx-auto max-w-[1400px] px-4 pt-5 pb-16 sm:px-6 lg:pt-8">
          <Suspense fallback={<LoadingBlocks rows={4} />}>
            <Routes>
              <Route path="/admin-panel" element={<OverviewPage />} />
              <Route path="/admin-panel/users" element={<UsersPage />} />
              <Route path="/admin-panel/users/:id" element={<UserDetailPage />} />
              <Route path="/admin-panel/activity" element={<ActivityPage />} />
              <Route path="/admin-panel/feedback" element={<FeedbackAdminPage />} />
              <Route path="/admin-panel/deleted" element={<DeletedPage />} />
              <Route path="/admin-panel/team" element={<TeamPage />} />
              <Route path="/admin-panel/audit" element={<AuditPage />} />
              <Route path="/admin-panel/system" element={<SystemPage />} />
              <Route path="*" element={<Navigate to="/admin-panel" replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </div>
  )
}

function AdminGate() {
  const { info, error, locked, load } = useAdmin()
  if (error)
    return (
      <Shell>
        <Card className="max-w-sm p-6 text-center">
          <p className="text-sm text-ink">{error.message}</p>
          <Button variant="secondary" className="mt-4" onClick={load}>
            Try again
          </Button>
        </Card>
      </Shell>
    )
  if (!info)
    return (
      <Shell>
        <LoadingBlocks rows={2} className="w-full max-w-sm" />
      </Shell>
    )
  if (locked) return <LockScreen />
  return <AdminLayout />
}

export default function AdminApp() {
  const { session, checking, offline, refresh } = useAuth()
  useEffect(() => {
    if (offline && session) toast.error(offline)
  }, [offline, session])
  if (checking)
    return (
      <Shell>
        <LoadingBlocks rows={2} className="w-full max-w-sm" />
      </Shell>
    )
  if (offline && !session)
    return (
      <Shell>
        <Card className="max-w-sm p-6 text-center">
          <p className="font-bold text-ink">Can't reach Kharcha right now</p>
          <p className="mt-1 text-sm text-muted">{offline}</p>
          <Button className="mt-4" onClick={refresh}>
            Try again
          </Button>
        </Card>
      </Shell>
    )
  if (!session) return <AdminLogin />
  if (session.user.mustChangePassword) return <ForcePasswordChange />
  if (!session.user.isAdmin) return <AccessDenied />
  return (
    <AdminProvider key={session.user.username}>
      <AdminGate />
    </AdminProvider>
  )
}
