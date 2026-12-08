import { createServices } from '..'
import { validateBackup } from '../backupService'
import { createLocalStorageAdapter, createMemoryStorage } from '../storage/localStorageAdapter'
import { createApiClient } from './client'

const q = (params = {}) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()
  return s ? `?${s}` : ''
}

/**
 * API-backed services with the SAME method names and return shapes as the local
 * services in ../, so DataContext and every page keep working unchanged.
 */
export function createApiServices(client = createApiClient()) {
  const expenses = {
    list: () => client.get('expenses?all=1'),
    getById: (id) => client.get(`expenses/${id}`),
    search: (params) => client.get('expenses' + q(params)),
    create: (input) => client.post('expenses', input),
    update: (id, input) => client.put(`expenses/${id}`, input),
    remove: (id) => client.del(`expenses/${id}`),
    removeMany: (ids) => client.post('expenses/bulk-delete', { ids }),
    setSettlement: (id, status) => client.put(`expenses/${id}/settlement`, { status }),
    toggleShareSettled: (id, personId) => client.post('settlements', { expenseId: id, personId }),
    settleAllWithPerson: async (personId) => (await client.post(`people/${personId}/settle-all`)).settledExpenses,
    settlementHistory: (params = {}) => client.get('settlements' + q(params)),
  }

  const categories = {
    list: () => client.get('categories'),
    create: (data) => client.post('categories', data),
    update: (id, data) => client.put(`categories/${id}`, data),
    remove: (id, { reassignTo } = {}) => client.del(`categories/${id}` + q({ reassign_to: reassignTo })),
    usage: (id) => client.get(`categories/${id}/usage`),
    addSubcategory: (categoryId, name) => client.post(`categories/${categoryId}/subcategories`, { name }),
    renameSubcategory: (categoryId, subId, name) => client.put(`subcategories/${subId}`, { name }),
    removeSubcategory: (categoryId, subId) => client.del(`subcategories/${subId}`),
  }

  const people = {
    list: () => client.get('people'),
    create: (data) => client.post('people', data),
    update: (id, data) => client.put(`people/${id}`, data),
    remove: (id) => client.del(`people/${id}`),
    usage: (id) => client.get(`people/${id}/usage`),
  }

  const debts = {
    list: () => client.get('debts'),
    create: (data) => client.post('debts', data),
    update: (id, data) => client.put(`debts/${id}`, data),
    setStatus: (id, status) => client.put(`debts/${id}/status`, { status }),
    remove: (id) => client.del(`debts/${id}`),
  }

  const recurring = {
    list: () => client.get('recurring'),
    create: (data) => client.post('recurring', data),
    update: (id, data) => client.put(`recurring/${id}`, data),
    setActive: (id, active) => client.put(`recurring/${id}/active`, { active }),
    remove: (id) => client.del(`recurring/${id}`),
    // The server generates due occurrences using the account's time zone.
    processDue: async () => (await client.post('recurring/process')).created,
  }

  const settings = {
    get: () => client.get('settings'),
    update: (patch) => client.put('settings', patch),
  }

  const backup = {
    exportData: () => client.get('backup/export'),
    // Instant preview in the browser; the server validates again on import.
    validate: validateBackup,
    async importData(validated, mode = 'merge') {
      const body = { backup: { type: 'kharcha-backup', schemaVersion: 2, data: validated.data }, mode }
      if (mode === 'replace') body.confirm = 'REPLACE'
      return client.post('backup/import', body, { timeout: 120000 })
    },
    clearAll: () => client.post('data/clear', { confirm: 'DELETE' }),
  }

  const auth = {
    me: () => client.get('auth/me', { silent401: true }),
    login: (username, password, { remember = false } = {}) => client.post('auth/login', { username, password, remember }),
    signup: (data) => client.post('auth/signup', data),
    logout: () => client.post('auth/logout'),
    questions: () => client.get('auth/security-questions'),
    forgotQuestions: (username) => client.post('auth/forgot-password/questions', { username }),
    forgotVerify: (username, answers) => client.post('auth/forgot-password/verify', { username, answers }),
    forgotReset: (resetToken, newPassword, confirmPassword) => client.post('auth/forgot-password/reset', { resetToken, newPassword, confirmPassword }),
    changePassword: (data) => client.post('auth/change-password', data),
    updateSecurityQuestions: (data) => client.put('auth/security-questions', data),
    updateProfile: (data) => client.put('auth/profile', data),
    deleteAccount: (data) => client.post('auth/delete-account', data),
  }

  return {
    mode: 'api',
    client,
    persistent: true,
    expenses,
    categories,
    people,
    debts,
    recurring,
    settings,
    backup,
    auth,
    feedback: {
      list: () => client.get('feedback'),
      // Photos are base64 in the JSON body; allow more time on slow mobile data.
      create: (input) => client.post('feedback', input, { timeout: 90000 }),
      remove: (id) => client.del(`feedback/${id}`),
      photo: (feedbackId, photoId) => client.blob(`feedback/${feedbackId}/photos/${photoId}`),
      inbox: (params = {}) => client.get('admin/feedback' + q(params)),
      update: (id, patch) => client.put(`admin/feedback/${id}`, patch),
    },
    admin: {
      session: () => client.get('admin/session'),
      elevate: (password) => client.post('admin/elevate', { password }),
      lock: () => client.post('admin/lock'),
      overview: (params) => client.get('admin/overview' + q(params)),
      users: (params) => client.get('admin/users' + q(params)),
      exportUsers: (params) => client.get('admin/users/export' + q(params), { timeout: 60000 }),
      user: (id) => client.get(`admin/users/${id}`),
      setStatus: (id, status, reason) => client.post(`admin/users/${id}/status`, { status, reason }),
      logoutUser: (id) => client.post(`admin/users/${id}/logout`),
      unlock: (id) => client.post(`admin/users/${id}/unlock`),
      resetPassword: (id) => client.post(`admin/users/${id}/reset-password`),
      setRole: (id, role) => client.put(`admin/users/${id}/role`, { role }),
      deleteUser: (id, confirm, reason) => client.post(`admin/users/${id}/delete`, { confirm, reason }),
      events: (params) => client.get('admin/events' + q(params)),
      deleted: (params) => client.get('admin/deleted-accounts' + q(params)),
      audit: (params) => client.get('admin/audit' + q(params)),
      system: () => client.get('admin/system'),
      feedback: (params) => client.get('admin/feedback' + q(params)),
      updateFeedback: (id, patch) => client.put(`admin/feedback/${id}`, patch),
      deleteFeedback: (id) => client.del(`admin/feedback/${id}`),
    },
    init: async () => {},
    bootstrap: () => client.get('bootstrap', { timeout: 60000 }),
    /** Demo data: generated in memory with the existing generator, then imported (merge). */
    async loadSampleData() {
      const mem = createServices(createLocalStorageAdapter({ storage: createMemoryStorage() }))
      await mem.init()
      const current = await categories.list()
      await mem.db.categories.replaceAll(current.map((c) => ({ ...c, subcategories: [...(c.subcategories || [])] })))
      const n = await mem.loadSampleData()
      await mem.recurring.processDue()
      const json = await mem.backup.exportData()
      const v = validateBackup(JSON.parse(JSON.stringify(json)))
      await backup.importData(v, 'merge')
      return n
    },
    async storageInfo() {
      const counts = await client.get('data/counts')
      return { counts, bytes: null, schemaVersion: 2 }
    },
  }
}
