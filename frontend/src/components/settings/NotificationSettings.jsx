import { useEffect, useState } from 'react'
import Toggle from './Toggle'
import { card } from './AccountSettings'
import api, { errorOf } from '../../services/api'
import { useToast } from '../../context/ToastContext'

const ROWS = [['likes', 'Likes', 'When someone likes your post.'], ['comments', 'Comments and replies', 'When someone comments on your post or replies to you.'], ['follows', 'Follows', 'New followers and follow requests.'], ['messages', 'Messages', 'When someone sends you a message.']]

export default function NotificationSettings() {
  const toast = useToast()
  const [s, setS] = useState(null)
  useEffect(() => { api.get('/settings/notifications').then((r) => setS(r.data.settings)).catch((e) => toast(errorOf(e).message, 'error')) }, []) // eslint-disable-line
  const change = async (k, v) => {
    const before = s
    setS({ ...s, [k]: v })                                   // optimistic; roll back if the save fails
    try { await api.put('/settings/notifications', { [k]: v }) } catch (e) { setS(before); toast(errorOf(e).message, 'error') }
  }
  return (
    <section className={card}><h2 className="font-semibold">Push these notifications</h2>
      {!s ? <p className="mt-2 text-sm text-ink-soft">Loading…</p> : <div className="divide-y divide-black/10 dark:divide-night-line">{ROWS.map(([k, label, d]) => <Toggle key={k} checked={s[k]} onChange={(v) => change(k, v)} label={label} description={d} />)}</div>}
    </section>
  )
}
