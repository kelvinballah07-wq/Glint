import axios from 'axios'

const api = axios.create({ baseURL: `${import.meta.env.VITE_API_URL || ''}/api` })

export const tokenStore = {
  get: () => localStorage.getItem('glint-token') || sessionStorage.getItem('glint-token'),
  set: (token, remember) => {
    tokenStore.clear()
    ;(remember ? localStorage : sessionStorage).setItem('glint-token', token)
  },
  clear: () => { localStorage.removeItem('glint-token'); sessionStorage.removeItem('glint-token') },
}

api.interceptors.request.use((cfg) => {
  const t = tokenStore.get()
  if (t) cfg.headers.Authorization = `Bearer ${t}`
  return cfg
})

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const onAuthPage = /^\/(login|register|forgot-password|reset-password)/.test(location.pathname)
    if (err.response?.status === 401 && tokenStore.get() && !onAuthPage) {
      tokenStore.clear()
      location.assign('/login')
    }
    return Promise.reject(err)
  },
)

const API_BASE = import.meta.env.VITE_API_URL || ''

// Turns a failed request into a message a person can act on. The cases look alike to a user but have different causes.
export const errorOf = (err) => {
  const data = err.response?.data
  let message = data?.error
  if (!message) {
    const where = `${err.config?.method?.toUpperCase() || ''} ${(err.config?.baseURL || '') + (err.config?.url || '')}`
    if (!err.response) {
      // No reply at all: offline, server asleep/down, wrong URL, or the browser blocked it (CORS)
      message = navigator.onLine === false ? "You're offline. Check your connection." : "Can't reach the server. It may be waking up, so try again in a minute."
      console.error(`[Glint] No response from the backend for ${where} (${err.code || err.message}). API base: ${API_BASE || '(this site)'}. ` +
        'Check: 1) VITE_API_URL points at your running backend, 2) the backend URL opens /api/health, 3) CORS_ORIGINS on the backend includes this site\'s address.')
    } else if (import.meta.env.PROD && !API_BASE && [404, 405].includes(err.response.status)) {
      message = "This site isn't connected to its backend yet. VITE_API_URL is not set."
      console.error('[Glint] VITE_API_URL is empty in this build, so API calls went to the frontend host itself. Set it in Vercel and redeploy.')
    } else {
      message = `The server had a problem (error ${err.response.status}). Please try again.`
      console.error(`[Glint] ${where} -> HTTP ${err.response.status}`)
    }
  }
  return { message, fields: data?.fields || {} }
}

export default api
