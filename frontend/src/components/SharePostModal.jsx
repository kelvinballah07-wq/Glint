import { useEffect, useState } from 'react'
import { Check, Link2 } from 'lucide-react'
import Modal from './Modal'
import Avatar from './Avatar'
import api, { errorOf } from '../services/api'
import { useToast } from '../context/ToastContext'

export default function SharePostModal({ postId, onClose }) {
  const toast = useToast()
  const [recent, setRecent] = useState(null)
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  const [sent, setSent] = useState({})
  const [busy, setBusy] = useState(null)
  useEffect(() => { api.get('/conversations').then((r) => setRecent(r.data.conversations.map((c) => c.user))).catch(() => setRecent([])) }, [])
  useEffect(() => {
    const t = q.trim()
    if (!t) { setRes(null); return }
    const id = setTimeout(() => api.get('/search', { params: { q: t, type: 'users', limit: 8 } }).then((r) => setRes(r.data.users)).catch(() => setRes([])), 250)
    return () => clearTimeout(id)
  }, [q])

  const send = async (u) => {
    setBusy(u.id)
    try {
      const { data } = await api.post('/conversations', { user_id: u.id })
      await api.post('/messages', { conversation_id: data.conversation.id, shared_post_id: postId })
      setSent((s) => ({ ...s, [u.id]: true })); toast(`Sent to @${u.username}`)
    } catch (e) { toast(errorOf(e).message, 'error') } finally { setBusy(null) }
  }
  const copy = async () => { try { await navigator.clipboard.writeText(`${location.origin}/p/${postId}`); toast('Link copied') } catch { toast("Couldn't copy the link.", 'error') } }
  const list = q.trim() ? res : recent
  return (
    <Modal title="Share" onClose={onClose}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" className="input" />
      <ul className="mt-3 max-h-64 min-h-[120px] space-y-1 overflow-y-auto">
        {list === null && <li className="py-6 text-center text-sm text-ink-soft">Loading…</li>}
        {list?.length === 0 && <li className="py-6 text-center text-sm text-ink-soft dark:text-white/60">{q.trim() ? `No one found for “${q}”.` : 'Search for someone to send this to.'}</li>}
        {list?.map((u) => (
          <li key={u.id} className="flex items-center gap-3 rounded-lg p-2">
            <Avatar user={u} size={40} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{u.username}</span><span className="block truncate text-xs text-ink-soft dark:text-white/60">{u.full_name}</span></span>
            {sent[u.id] ? <span className="flex items-center gap-1 text-sm text-emerald-500"><Check size={16} /> Sent</span> : <button onClick={() => send(u)} disabled={busy === u.id} className="btn-primary !px-3.5 !py-1.5">Send</button>}
          </li>
        ))}
      </ul>
      <button onClick={copy} className="btn mt-4 w-full border border-black/10 dark:border-white/15"><Link2 size={16} /> Copy link</button>
    </Modal>
  )
}
