import { useEffect, useState } from 'react'
import Modal from '../Modal'
import Avatar from '../Avatar'
import api, { errorOf } from '../../services/api'
import { useToast } from '../../context/ToastContext'

export default function NewChatModal({ onClose, onPicked }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  useEffect(() => {
    const t = q.trim()
    if (!t) { setRes(null); return }
    const id = setTimeout(() => api.get('/search', { params: { q: t, type: 'users', limit: 8 } }).then((r) => setRes(r.data.users)).catch(() => setRes([])), 250)
    return () => clearTimeout(id)
  }, [q])
  const pick = async (u) => {
    try { const { data } = await api.post('/conversations', { user_id: u.id }); onPicked(data.conversation) }
    catch (e) { toast(errorOf(e).message, 'error') }
  }
  return (
    <Modal title="New message" onClose={onClose}>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or username" aria-label="Search people" className="input" />
      <ul className="mt-3 min-h-[160px] space-y-1">
        {res === null && <li className="py-8 text-center text-sm text-ink-soft dark:text-white/60">Search for someone to chat with.</li>}
        {res?.length === 0 && <li className="py-8 text-center text-sm text-ink-soft dark:text-white/60">No one found for “{q}”.</li>}
        {res?.map((u) => (
          <li key={u.id}><button onClick={() => pick(u)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-black/5 dark:hover:bg-white/10">
            <Avatar user={u} size={42} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{u.username}</span><span className="block truncate text-sm text-ink-soft dark:text-white/60">{u.full_name}</span></span>
          </button></li>
        ))}
      </ul>
    </Modal>
  )
}
