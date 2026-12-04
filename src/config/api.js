/**
 * API configuration. Values come from Vite env variables at build time (see .env.example).
 * No secrets ever belong here — everything in the frontend is public.
 */

// Recommended: '/api/v1/' — the Render rewrite (or the Vite dev proxy) forwards it to PHP,
// so the browser only ever talks to one site and the login cookie stays first-party.
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1/').replace(/\/?$/, '/')

// Only set VITE_API_CROSS_SITE=true if the browser must call a different domain directly
// (backend session mode "cross_site"). Sends cookies cross-site; Safari/iPhone may block them.
export const API_CROSS_SITE = import.meta.env.VITE_API_CROSS_SITE === 'true'

export const API_TIMEOUT_MS = 20000
