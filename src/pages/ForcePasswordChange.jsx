import { KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Card, Field, Input } from '../components/common/ui'
import { useAuth } from '../context/AuthContext'
import { validatePasswordClient } from './LoginPage'

/** Shown when an admin has issued a temporary password: nothing else works until it's replaced. */
export function ForcePasswordChange() {
  const { user, auth, refresh, logout } = useAuth()
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.currentPassword) errs.currentPassword = 'Enter the temporary password you were given.'
    const p = validatePasswordClient(form.newPassword)
    if (p) errs.newPassword = p
    if (form.confirmPassword !== form.newPassword) errs.confirmPassword = 'Passwords do not match.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await auth.changePassword(form)
      toast.success('Password changed — welcome back')
      await refresh()
    } catch (err) {
      if (err.errors) setErrors(err.errors)
      else toast.error(err.message)
      setBusy(false)
    }
  }
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <Card className="w-full max-w-sm p-6 sm:p-7">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand">
          <KeyRound className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-xl font-extrabold text-ink">Choose a new password</h1>
        <p className="mt-1 text-sm text-muted">Hi {user?.name?.split(' ')[0] || 'there'} — your password was reset by an administrator. Set your own password to continue.</p>
        <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-4">
          <Field label="Temporary password" error={errors.currentPassword}>
            <Input
              type="password"
              autoComplete="current-password"
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              invalid={!!errors.currentPassword}
            />
          </Field>
          <Field label="New password" error={errors.newPassword} hint="At least 8 characters.">
            <Input type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} invalid={!!errors.newPassword} />
          </Field>
          <Field label="Confirm new password" error={errors.confirmPassword}>
            <Input
              type="password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              invalid={!!errors.confirmPassword}
            />
          </Field>
          <Button type="submit" loading={busy} className="w-full justify-center">
            Save new password
          </Button>
        </form>
        <button type="button" onClick={logout} className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
          <LogOut className="h-3.5 w-3.5" /> Log out
        </button>
      </Card>
    </div>
  )
}
