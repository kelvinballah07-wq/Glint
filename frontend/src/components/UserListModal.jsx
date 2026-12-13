import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Modal from './Modal'
import Avatar from './Avatar'
import FollowButton from './FollowButton'
import { BadgeCheck } from 'lucide-react'
import { errorOf } from '../services/api'

export default function UserListModal({ title, load, onClose, empty = 'Nobody here yet.' }) {
  const [users, setUsers] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { load().then(setUsers).catch((e) => setError(errorOf(e).message)) }, []) // eslint-disable-line
  return (
    <Modal title={title} onClose={onClose}>
      {error ? <p className="text-sm text-red-500">{error}</p> : users === null ? <p className="text-sm text-ink-soft">Loading…</p> : users.length === 0 ? <p className="py-6 text-center text-sm text-ink-soft dark:text-white/60">{empty}</p> : (
        <ul className="space-y-3">
          {users.map((u) => (
            <li key={u.id} className="flex items-center gap-3">
              <Link to={`/u/${u.username}`} onClick={onClose}><Avatar user={u} size={44} /></Link>
              <Link to={`/u/${u.username}`} onClick={onClose} className="min-w-0 flex-1">
                <span className="flex items-center gap-1 truncate text-sm font-semibold">{u.username}{!!u.is_verified && <BadgeCheck size={14} className="text-glint" />}</span>
                <span className="block truncate text-sm text-ink-soft dark:text-white/60">{u.full_name}</span>
              </Link>
              {!u.is_me && <FollowButton user={u} />}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
