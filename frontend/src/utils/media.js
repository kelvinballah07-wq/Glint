// Uploaded files are served by the backend. In dev Vite proxies /uploads; in production VITE_API_URL points to Render.
export const mediaUrl = (path) => (!path ? '' : /^https?:/.test(path) ? path : `${import.meta.env.VITE_API_URL || ''}${path}`)
