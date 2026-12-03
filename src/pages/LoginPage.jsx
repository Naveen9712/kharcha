import { motion } from 'framer-motion'
import { Eye, EyeOff, IndianRupee, Lock, PieChart, Split, User, Repeat } from 'lucide-react'
import { useState } from 'react'
import { APP_NAME } from '../constants'
import { useAuth } from '../context/AuthContext'
import { Button, Field, Input } from '../components/common/ui'

export default function LoginPage() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!username.trim() || !password) return setError('Enter your username and password.')
    setBusy(true)
    try {
      await login(username, password, { remember })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-[#0c1a1a] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -top-32 -left-24 h-[420px] w-[420px] rounded-full bg-[#14b8a6]/25 blur-3xl" />
        <div className="pointer-events-none absolute right-[-120px] bottom-[-80px] h-[380px] w-[380px] rounded-full bg-[#f59e0b]/15 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#14b8a6] text-[#04201d]">
            <IndianRupee className="h-5 w-5" strokeWidth={2.5} />
          </span>
          <span className="text-lg font-extrabold tracking-tight">{APP_NAME}</span>
        </div>
        <div className="relative max-w-md">
          <motion.h2 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="text-4xl leading-[1.1] font-extrabold tracking-tight">
            Know exactly where every rupee goes.
          </motion.h2>
          <p className="mt-4 text-[15px] leading-relaxed text-white/70">Track daily spending, split bills with friends, keep debts in check and get weekly, monthly and yearly reports — all calculated from your own data.</p>
          <div className="mt-8 grid grid-cols-2 gap-3">
            {[
              [PieChart, 'Live analytics'],
              [Split, 'Splits & settlements'],
              [Repeat, 'Recurring expenses'],
              [Lock, 'Stays on this device'],
            ].map(([Icon, label], i) => (
              <motion.div key={label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.08 }} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-semibold">
                <Icon className="h-4 w-4 text-[#5eead4]" /> {label}
              </motion.div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-white/40">Your data is stored only in this browser.</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white dark:text-[#04201d]">
              <IndianRupee className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-ink">{APP_NAME}</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Welcome back</h1>
          <p className="mt-1 text-sm text-muted">Sign in to your expense dashboard.</p>
          <form onSubmit={submit} className="mt-8 flex flex-col gap-4" noValidate>
            <Field label="Username" htmlFor="username">
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input id="username" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} className="h-11 pl-10" placeholder="admin" />
              </div>
            </Field>
            <Field label="Password" htmlFor="password">
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pr-11 pl-10" placeholder="••••••" />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
              Keep me signed in for 30 days
            </label>
            {error && (
              <motion.p initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger" role="alert">
                {error}
              </motion.p>
            )}
            <Button type="submit" size="lg" loading={busy} className="mt-1 w-full justify-center">
              Sign in
            </Button>
          </form>
          <div className="mt-6 rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-xs text-muted">
            First time? Default login is <b className="text-ink">admin</b> / <b className="text-ink">admin</b>. Change it in Settings after signing in.
          </div>
        </motion.div>
      </div>
    </div>
  )
}
