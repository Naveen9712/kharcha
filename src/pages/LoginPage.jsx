import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, CheckCircle2, Download, Eye, EyeOff, HardDrive, IndianRupee, KeyRound, Lock, PieChart, Repeat, ShieldCheck, Split, User, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button, cx, Field, Input, Select } from '../components/common/ui'
import { APP_NAME } from '../constants'
import { useAuth } from '../context/AuthContext'
import { downloadJSON } from '../services/exportService'
import { exportLocalBackup, inspectLocalData } from '../services/migration'

// Same rules as the server (AuthService.php) so most mistakes are caught before sending.
const USERNAME_RE = /^[a-z0-9](?:[a-z0-9._]*[a-z0-9])?$/
export function validatePasswordClient(pw, username = '') {
  if (!pw) return 'Enter a password.'
  if (pw.length < 8) return 'Password must be at least 8 characters.'
  if (pw.length > 128) return 'Password must be under 128 characters.'
  if (username && pw.toLowerCase() === username.toLowerCase()) return 'Password cannot be the same as your username.'
  return null
}
const normAnswer = (a) => (a || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')

function strength(pw) {
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  return Math.min(score, 4)
}

function PasswordInput({ id, value, onChange, invalid, autoComplete, placeholder = '••••••••' }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
      <Input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={onChange} invalid={invalid} className="h-11 pr-11 pl-10" placeholder={placeholder} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

function StrengthBar({ password }) {
  if (!password) return null
  const s = strength(password)
  const labels = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong']
  const colors = ['bg-danger', 'bg-danger', 'bg-owed', 'bg-success', 'bg-success']
  return (
    <div className="flex items-center gap-2">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cx('h-1 flex-1 rounded-full', i < s ? colors[s] : 'bg-surface-2')} />
        ))}
      </div>
      <span className="text-[11px] font-semibold text-muted">{labels[s]}</span>
    </div>
  )
}

const FormError = ({ message }) =>
  message ? (
    <motion.p initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger" role="alert">
      {message}
    </motion.p>
  ) : null

// ----------------------------------------------------------------------- login
function LoginForm({ onSwitch, initialUsername = '' }) {
  const { login } = useAuth()
  const [username, setUsername] = useState(initialUsername)
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!username.trim() || !password) return setError('Enter your username and password.')
    setBusy(true)
    try {
      await login(username.trim(), password, { remember })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Username" htmlFor="username">
        <div className="relative">
          <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input id="username" autoComplete="username" autoCapitalize="none" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} className="h-11 pl-10" placeholder="your.username" />
        </div>
      </Field>
      <Field label="Password" htmlFor="password">
        <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
          Keep me signed in for 30 days
        </label>
        <button type="button" onClick={() => onSwitch('forgot', username)} className="text-sm font-semibold text-brand hover:underline">
          Forgot password?
        </button>
      </div>
      <FormError message={error} />
      <Button type="submit" size="lg" loading={busy} className="mt-1 w-full justify-center">
        Log in
      </Button>
      <p className="text-center text-sm text-muted">
        New here?{' '}
        <button type="button" onClick={() => onSwitch('signup')} className="font-semibold text-brand hover:underline">
          Create an account
        </button>
      </p>
    </form>
  )
}

// ---------------------------------------------------------------------- signup
function SignupForm({ onSwitch, questions }) {
  const { signup } = useAuth()
  const [form, setForm] = useState({ name: '', username: '', password: '', confirmPassword: '', question1: '', answer1: '', question2: '', answer2: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setErrors((e) => {
      const n = { ...e }
      Object.keys(patch).forEach((k) => delete n[k])
      return n
    })
  }

  const validate = () => {
    const e = {}
    const name = form.name.trim().replace(/\s+/g, ' ')
    const username = form.username.trim().toLowerCase()
    if (name.length < 2) e.name = 'Enter your full name (at least 2 characters).'
    else if (name.length > 80) e.name = 'Name must be under 80 characters.'
    if (username.length < 3 || username.length > 30) e.username = 'Username must be 3–30 characters.'
    else if (!USERNAME_RE.test(username) || /[._]{2}/.test(username)) e.username = 'Use letters, numbers, dots and underscores (start and end with a letter or number).'
    const pw = validatePasswordClient(form.password, username)
    if (pw) e.password = pw
    if (form.confirmPassword !== form.password) e.confirmPassword = 'Passwords do not match.'
    if (!form.question1) e.question1 = 'Choose security question 1.'
    if (!form.question2) e.question2 = 'Choose security question 2.'
    if (form.question1 && form.question1 === form.question2) e.question2 = 'Choose two different questions.'
    if (normAnswer(form.answer1).length < 2) e.answer1 = 'Answer must be at least 2 characters.'
    if (normAnswer(form.answer2).length < 2) e.answer2 = 'Answer must be at least 2 characters.'
    if (!e.answer1 && !e.answer2 && normAnswer(form.answer1) === normAnswer(form.answer2)) e.answer2 = 'Use a different answer for each question.'
    return e
  }

  const submit = async (ev) => {
    ev.preventDefault()
    setError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      await signup({ ...form, username: form.username.trim().toLowerCase(), question1: Number(form.question1), question2: Number(form.question2) })
      toast.success('Account created — welcome to Kharcha!')
    } catch (err) {
      if (err.errors) setErrors(err.errors)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const qOptions = (exclude) =>
    questions.map((q) => (
      <option key={q.id} value={q.id} disabled={String(q.id) === String(exclude)}>
        {q.text}
      </option>
    ))

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={errors.name} required>
          <Input autoComplete="name" value={form.name} onChange={(e) => set({ name: e.target.value })} invalid={!!errors.name} maxLength={80} placeholder="Ananya Sharma" autoFocus />
        </Field>
        <Field label="Username" error={errors.username} hint={!errors.username ? 'Letters, numbers, . and _' : undefined} required>
          <Input autoComplete="username" autoCapitalize="none" value={form.username} onChange={(e) => set({ username: e.target.value })} invalid={!!errors.username} maxLength={30} placeholder="ananya.s" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Password" error={errors.password} required>
          <PasswordInput autoComplete="new-password" value={form.password} onChange={(e) => set({ password: e.target.value })} invalid={!!errors.password} placeholder="At least 8 characters" />
          <StrengthBar password={form.password} />
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword} required>
          <PasswordInput autoComplete="new-password" value={form.confirmPassword} onChange={(e) => set({ confirmPassword: e.target.value })} invalid={!!errors.confirmPassword} placeholder="Repeat password" />
        </Field>
      </div>

      <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-ink">
          <ShieldCheck className="h-4 w-4 text-brand" /> Security questions
        </p>
        <p className="mt-0.5 text-xs text-muted">These are the only way to reset your password — there is no email or phone recovery. Pick answers only you know (they can be made up) and remember them.</p>
        <div className="mt-3 grid gap-3">
          <Field label="Question 1" error={errors.question1} required>
            <Select value={form.question1} onChange={(e) => set({ question1: e.target.value })} invalid={!!errors.question1}>
              <option value="">Choose a question</option>
              {qOptions(form.question2)}
            </Select>
          </Field>
          <Field label="Answer 1" error={errors.answer1} required>
            <Input value={form.answer1} onChange={(e) => set({ answer1: e.target.value })} invalid={!!errors.answer1} maxLength={100} autoComplete="off" />
          </Field>
          <Field label="Question 2" error={errors.question2} required>
            <Select value={form.question2} onChange={(e) => set({ question2: e.target.value })} invalid={!!errors.question2}>
              <option value="">Choose a different question</option>
              {qOptions(form.question1)}
            </Select>
          </Field>
          <Field label="Answer 2" error={errors.answer2} hint="Answers are not case-sensitive." required>
            <Input value={form.answer2} onChange={(e) => set({ answer2: e.target.value })} invalid={!!errors.answer2} maxLength={100} autoComplete="off" />
          </Field>
        </div>
      </div>

      <FormError message={error && !Object.keys(errors).length ? error : ''} />
      <Button type="submit" size="lg" loading={busy} icon={UserPlus} className="w-full justify-center">
        Create account
      </Button>
      <p className="text-center text-sm text-muted">
        Already have an account?{' '}
        <button type="button" onClick={() => onSwitch('login')} className="font-semibold text-brand hover:underline">
          Log in
        </button>
      </p>
    </form>
  )
}

// ------------------------------------------------------------- forgot password
function ForgotForm({ onSwitch, initialUsername = '' }) {
  const { auth } = useAuth()
  const [step, setStep] = useState(1)
  const [username, setUsername] = useState(initialUsername)
  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState(['', ''])
  const [token, setToken] = useState('')
  const [pw, setPw] = useState({ newPassword: '', confirmPassword: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (fn) => {
    setError('')
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      if (err.errors) setErrors(err.errors)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const stepUsername = (e) => {
    e.preventDefault()
    if (!username.trim()) return setError('Enter your username.')
    run(async () => {
      const r = await auth.forgotQuestions(username.trim())
      setQuestions(r.questions)
      setStep(2)
    })
  }
  const stepAnswers = (e) => {
    e.preventDefault()
    if (answers.some((a) => !a.trim())) return setError('Answer both questions.')
    run(async () => {
      const r = await auth.forgotVerify(username.trim(), answers)
      setToken(r.resetToken)
      setStep(3)
    })
  }
  const stepReset = (e) => {
    e.preventDefault()
    const errs = {}
    const p = validatePasswordClient(pw.newPassword, username.trim().toLowerCase())
    if (p) errs.newPassword = p
    if (pw.confirmPassword !== pw.newPassword) errs.confirmPassword = 'Passwords do not match.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    run(async () => {
      await auth.forgotReset(token, pw.newPassword, pw.confirmPassword)
      setStep(4)
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-muted">
        {['Username', 'Questions', 'New password'].map((label, i) => (
          <span key={label} className={cx('flex items-center gap-1.5', step > i ? 'text-brand' : '')}>
            <span className={cx('grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold', step > i ? 'bg-brand text-white dark:text-[#04201d]' : 'bg-surface-2')}>{i + 1}</span>
            {label}
            {i < 2 && <span className="mx-1 h-px w-4 bg-line-strong" />}
          </span>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.2 }}>
          {step === 1 && (
            <form onSubmit={stepUsername} className="flex flex-col gap-4" noValidate>
              <Field label="Your username">
                <Input autoFocus autoCapitalize="none" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} className="h-11" />
              </Field>
              <FormError message={error} />
              <Button type="submit" size="lg" loading={busy} className="w-full justify-center">
                Continue
              </Button>
            </form>
          )}
          {step === 2 && (
            <form onSubmit={stepAnswers} className="flex flex-col gap-4" noValidate>
              <p className="text-sm text-ink-2">Answer your two security questions. Answers are not case-sensitive.</p>
              {questions.map((q, i) => (
                <Field key={q.id} label={q.text}>
                  <Input autoFocus={i === 0} autoComplete="off" value={answers[i]} onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))} className="h-11" />
                </Field>
              ))}
              <FormError message={error} />
              <Button type="submit" size="lg" loading={busy} className="w-full justify-center">
                Verify answers
              </Button>
              <p className="text-xs text-muted">After 3 wrong attempts, recovery is locked for an hour to protect your account.</p>
            </form>
          )}
          {step === 3 && (
            <form onSubmit={stepReset} className="flex flex-col gap-4" noValidate>
              <p className="flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2 text-sm font-medium text-success">
                <CheckCircle2 className="h-4 w-4" /> Answers verified. Choose a new password (within 10 minutes).
              </p>
              <Field label="New password" error={errors.newPassword}>
                <PasswordInput autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} invalid={!!errors.newPassword} />
                <StrengthBar password={pw.newPassword} />
              </Field>
              <Field label="Confirm new password" error={errors.confirmPassword}>
                <PasswordInput autoComplete="new-password" value={pw.confirmPassword} onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })} invalid={!!errors.confirmPassword} />
              </Field>
              <FormError message={error && !Object.keys(errors).length ? error : ''} />
              <Button type="submit" size="lg" loading={busy} icon={KeyRound} className="w-full justify-center">
                Set new password
              </Button>
            </form>
          )}
          {step === 4 && (
            <div className="flex flex-col gap-4">
              <p className="flex items-start gap-2 rounded-xl bg-success-soft px-3 py-3 text-sm font-medium text-success">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Your password has been changed and all devices have been logged out. Log in with your new password.
              </p>
              <Button size="lg" onClick={() => onSwitch('login', username)} className="w-full justify-center">
                Go to log in
              </Button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      {step < 4 && (
        <button type="button" onClick={() => onSwitch('login', username)} className="flex items-center justify-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Back to log in
        </button>
      )}
    </div>
  )
}

// ------------------------------------------------------------------------ page
const TITLES = {
  login: ['Welcome back', 'Log in to your expense dashboard.'],
  signup: ['Create your account', 'Username and password — no email or phone needed.'],
  forgot: ['Reset your password', 'Verify your security answers to choose a new password.'],
}

export default function LoginPage() {
  const { auth } = useAuth()
  const [mode, setMode] = useState('login')
  const [carryUsername, setCarryUsername] = useState('')
  const [questions, setQuestions] = useState([])
  const [local, setLocal] = useState(null)

  useEffect(() => {
    auth.questions().then((r) => setQuestions(r.questions)).catch(() => {})
    inspectLocalData().then(setLocal)
  }, [auth])

  const switchTo = (m, username = '') => {
    setCarryUsername(username)
    setMode(m)
  }

  const downloadLocal = async () => {
    downloadJSON(await exportLocalBackup(), `${APP_NAME}-this-device-backup-${new Date().toISOString().slice(0, 10)}.json`)
    toast.success('Backup of this device’s data downloaded')
  }

  const [title, subtitle] = TITLES[mode]
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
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
          <p className="mt-4 text-[15px] leading-relaxed text-white/70">Track daily spending, split bills with friends, keep debts in check and get weekly, monthly and yearly reports — on every device you sign in from.</p>
          <div className="mt-8 grid grid-cols-2 gap-3">
            {[
              [PieChart, 'Live analytics'],
              [Split, 'Splits & settlements'],
              [Repeat, 'Recurring expenses'],
              [Lock, 'Private to your account'],
            ].map(([Icon, label], i) => (
              <motion.div key={label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.08 }} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-semibold">
                <Icon className="h-4 w-4 text-[#5eead4]" /> {label}
              </motion.div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-white/40">Your data is stored in your own account and is never shared.</p>
      </div>

      <div className="flex items-start justify-center p-6 sm:items-center">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className={cx('w-full py-6', mode === 'signup' ? 'max-w-lg' : 'max-w-sm')}>
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white dark:text-[#04201d]">
              <IndianRupee className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-ink">{APP_NAME}</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
          <p className="mt-1 mb-7 text-sm text-muted">{subtitle}</p>
          <AnimatePresence mode="wait">
            <motion.div key={mode} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
              {mode === 'login' && <LoginForm onSwitch={switchTo} initialUsername={carryUsername} />}
              {mode === 'signup' && <SignupForm onSwitch={switchTo} questions={questions} />}
              {mode === 'forgot' && <ForgotForm onSwitch={switchTo} initialUsername={carryUsername} />}
            </motion.div>
          </AnimatePresence>

          {local && !local.migratedTo && (
            <div className="mt-6 rounded-xl border border-line bg-surface-2 p-3 text-xs text-ink-2">
              <p className="flex items-center gap-2 font-bold text-ink">
                <HardDrive className="h-4 w-4 text-brand" /> Data found on this device
              </p>
              <p className="mt-1">
                This browser has {local.counts.expenses} expense{local.counts.expenses === 1 ? '' : 's'} from the earlier offline version. After you log in or sign up, you can import {local.counts.expenses === 1 ? 'it' : 'them'} into your account. Nothing is deleted.
              </p>
              <button type="button" onClick={downloadLocal} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">
                <Download className="h-3.5 w-3.5" /> Download a backup file first
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  )
}
