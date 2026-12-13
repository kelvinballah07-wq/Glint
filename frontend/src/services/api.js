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

export const errorOf = (err) => ({
  message: err.response?.data?.error || (err.request ? 'Cannot reach the server. Check your connection.' : 'Something went wrong.'),
  fields: err.response?.data?.fields || {},
})

export default api
