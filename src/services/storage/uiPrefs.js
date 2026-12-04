/**
 * Small, non-sensitive UI preferences cached in the browser (allowed to stay local):
 * the theme, so index.html can paint the right colours before the app loads.
 * Financial data never goes here.
 */
const THEME_KEY = 'kharcha-ui:theme'

export function cacheTheme(theme) {
  try {
    if (theme) localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* storage unavailable — fine */
  }
}

export function cachedTheme() {
  try {
    return localStorage.getItem(THEME_KEY)
  } catch {
    return null
  }
}
