import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Modal from './Modal'
import Avatar from './Avatar'
import api, { errorOf } from '../services/api'
import { useToast } from '../context/ToastContext'

export default function RequestsModal({ onClose, onChanged }) {
  const toast = useToast()
  const [list, setList] = useState(null)
  useEffect(() => { api.get('/follow-requests').then((r) => setList(r.data.requests)).catch((e) => toast(errorOf(e).message, 'error')) }, []) // eslint-disable-line
  const act = async (r, what) => {
    try { await api.post(`/follow-requests/${r.request_id}/${what}`); setList((l) => l.filter((x) => x.request_id !== r.request_id)); onChanged(what === 'approve' ? 1 : 0, 1); toast(what === 'approve' ? `${r.username} can now see your posts` : 'Request declined') }
    catch (e) { toast(errorOf(e).message, 'error') }
  }
  return (
    <Modal title="Follow requests" onClose={onClose}>
      {list === null ? <p className="text-sm text-ink-soft">Loading…</p> : list.length === 0 ? <p className="py-6 text-center text-sm text-ink-soft dark:text-white/60">No pending requests.</p> : (
        <ul className="space-y-3">{list.map((r) => (
          <li key={r.request_id} className="flex items-center gap-3">
            <Link to={`/u/${r.username}`} onClick={onClose}><Avatar user={r} size={44} /></Link>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{r.username}</p><p className="truncate text-sm text-ink-soft dark:text-white/60">{r.full_name}</p></div>
            <button onClick={() => act(r, 'approve')} className="btn-primary !px-3.5 !py-1.5">Approve</button>
            <button onClick={() => act(r, 'reject')} className="btn border border-black/10 !px-3.5 !py-1.5 dark:border-white/15">Decline</button>
          </li>))}</ul>
      )}
    </Modal>
  )
}
