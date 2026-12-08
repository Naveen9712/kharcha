import { format, formatDistanceToNowStrict, parseISO } from 'date-fns'

export const toDate = (iso) => (iso ? (iso instanceof Date ? iso : parseISO(iso)) : null)
export const fmtDate = (iso) => (iso ? format(toDate(iso), 'dd MMM yyyy') : '—')
export const fmtDateTime = (iso) => (iso ? format(toDate(iso), 'dd MMM yyyy, h:mm a') : '—')
export const fmtDay = (day) => (day ? format(parseISO(day), 'dd MMM') : '')
export const ago = (iso) => (iso ? `${formatDistanceToNowStrict(toDate(iso))} ago` : 'Never')
export const num = (n) => (n ?? 0).toLocaleString('en-IN')
export const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(a / b >= 0.1 ? 0 : 1)}%` : '0%')
export const bytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`)

export const ROLE_LABEL = { user: 'User', support: 'Support', admin: 'Admin', owner: 'Owner' }
export const ROLE_TONE = { user: 'neutral', support: 'brand', admin: 'owed', owner: 'danger' }
export const STATE_LABEL = { active: 'Active', inactive: 'Inactive', disabled: 'Disabled' }
export const STATE_TONE = { active: 'success', inactive: 'neutral', disabled: 'danger' }

/** Human labels for account / security events recorded by the API. */
export const EVENT_LABEL = {
  signup: 'Signed up',
  login: 'Logged in',
  logout: 'Logged out',
  login_failed: 'Failed login (wrong password)',
  login_blocked_disabled: 'Login attempt on disabled account',
  account_locked: 'Locked out after failed logins',
  recovery_failed: 'Failed password recovery',
  password_reset: 'Reset password with security questions',
  password_changed: 'Changed password',
  temporary_password_replaced: 'Replaced temporary password',
  security_questions_changed: 'Changed security questions',
  profile_updated: 'Updated profile',
  data_imported: 'Imported a backup',
  data_cleared: 'Cleared all data',
  feedback_sent: 'Sent feedback',
  account_disabled: 'Account disabled by admin',
  account_enabled: 'Account re-enabled by admin',
  sessions_revoked_by_admin: 'Logged out everywhere by admin',
  account_unlocked_by_admin: 'Unlocked by admin',
  password_reset_by_admin: 'Temporary password issued by admin',
  role_changed: 'Role changed',
  admin_login: 'Opened the admin panel',
  admin_login_failed: 'Wrong password for admin panel',
}
export const EVENT_TONE = (t) => (/failed|locked|blocked|disabled|cleared/.test(t) ? 'danger' : /admin|role/.test(t) ? 'owed' : t === 'signup' ? 'success' : 'neutral')

export const AUDIT_LABEL = {
  admin_login: 'Opened admin panel',
  user_disabled: 'Disabled account',
  user_enabled: 'Re-enabled account',
  user_logged_out: 'Logged user out everywhere',
  user_unlocked: 'Unlocked account',
  user_password_reset: 'Issued temporary password',
  user_deleted: 'Deleted account',
  role_changed: 'Changed role',
  users_exported: 'Exported user list',
  feedback_updated: 'Updated feedback',
  feedback_deleted: 'Deleted feedback',
}
