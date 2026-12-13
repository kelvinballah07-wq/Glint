import { useEffect, useState } from 'react'
import api, { errorOf } from '../services/api'
import { useToast } from '../context/ToastContext'

export default function FollowButton({ user, onChange, className = '' }) {
  const toast = useToast()
  const [s, setS] = useState({ following: !!user.following, requested: !!user.requested })
  const [busy, setBusy] = useState(false)
  useEffect(() => setS({ following: !!user.following, requested: !!user.requested }), [user.following, user.requested])

  const click = async () => {
    if (busy) return
    const before = s, undo = s.following || s.requested
    setBusy(true)
    setS(undo ? { following: false, requested: false } : { ...s, following: true })  // optimistic
    try {
      const { data } = await api[undo ? 'delete' : 'post'](`/users/${user.id}/follow`)
      setS({ following: data.following, requested: data.requested })
      onChange?.(data)
    } catch (e) { setS(before); toast(errorOf(e).message, 'error') }
    finally { setBusy(false) }
  }
  const label = s.following ? 'Following' : s.requested ? 'Requested' : 'Follow'
  const style = s.following || s.requested ? 'border border-black/10 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10' : 'bg-glint text-white hover:bg-glint-deep'
  return <button onClick={click} disabled={busy} className={`btn !px-3.5 !py-1.5 ${style} ${className}`}>{label}</button>
}
