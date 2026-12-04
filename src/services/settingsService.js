import { DEFAULT_ADMIN } from '../constants'
import { DEFAULT_REMINDERS } from '../utils/calculations/reminders'
import { generateId } from '../utils/id'
import { sha256 } from '../utils/sha256'

export const DEFAULT_SETTINGS = {
  theme: 'light', // 'light' | 'dark' | 'system'
  displayName: 'Admin',
  defaultPaymentMethod: 'upi',
  pageSize: 25,
  reduceMotion: false,
  reminders: DEFAULT_REMINDERS,
  reminderDismissals: {}, // { endOfDay: 'yyyy-MM-dd', debts: 'yyyy-MM-dd' } — "hide for today"
  notificationLog: {}, // { endOfDay: 'yyyy-MM-dd', debts: 'yyyy-MM-dd' } — phone notification sent today
}

export function createSettingsService(db) {
  return {
    async get() {
      return { ...DEFAULT_SETTINGS, ...((await db.getSettings()) || {}) }
    },
    async update(patch) {
      const next = { ...DEFAULT_SETTINGS, ...((await db.getSettings()) || {}), ...patch }
      await db.setSettings(next)
      return next
    },
  }
}

const hash = (salt, password) => sha256(`${salt}:${password}`)
const SESSION_HOURS = 12
const REMEMBER_DAYS = 30

/**
 * Local admin gate. This is a convenience lock for a single-user browser app —
 * NOT real security (anyone with devtools can read localStorage). Replace with a
 * server-side auth provider when a backend is added.
 */
export function createAuthService(db) {
  async function credentials() {
    let auth = await db.getAuth()
    if (!auth) {
      const salt = generateId()
      auth = { username: DEFAULT_ADMIN.username, salt, passwordHash: hash(salt, DEFAULT_ADMIN.password), isDefault: true }
      await db.setAuth(auth)
    }
    return auth
  }

  return {
    credentials,
    async getSession() {
      const s = await db.getSession()
      if (!s || !s.expiresAt || new Date(s.expiresAt) < new Date()) {
        if (s) await db.setSession(null)
        return null
      }
      return s
    },
    async login(username, password, { remember = false } = {}) {
      const auth = await credentials()
      const ok = username.trim().toLowerCase() === auth.username.toLowerCase() && hash(auth.salt, password) === auth.passwordHash
      if (!ok) throw new Error('Incorrect username or password.')
      const ms = remember ? REMEMBER_DAYS * 864e5 : SESSION_HOURS * 36e5
      const session = { username: auth.username, loggedInAt: new Date().toISOString(), expiresAt: new Date(Date.now() + ms).toISOString(), usingDefault: !!auth.isDefault }
      await db.setSession(session)
      return session
    },
    logout: () => db.setSession(null),
    async changeCredentials({ currentPassword, username, newPassword }) {
      const auth = await credentials()
      if (hash(auth.salt, currentPassword) !== auth.passwordHash) throw new Error('Current password is incorrect.')
      const u = (username || '').trim()
      if (u.length < 3) throw new Error('Username must be at least 3 characters.')
      if (newPassword && newPassword.length < 4) throw new Error('New password must be at least 4 characters.')
      const salt = generateId()
      const next = { username: u, salt, passwordHash: hash(salt, newPassword || currentPassword), isDefault: false }
      await db.setAuth(next)
      const s = await db.getSession()
      if (s) await db.setSession({ ...s, username: u, usingDefault: false })
      return { username: u }
    },
  }
}
