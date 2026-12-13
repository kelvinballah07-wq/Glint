import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Play } from 'lucide-react'
import Avatar from '../components/Avatar'
import FollowButton from '../components/FollowButton'
import useInfinite from '../hooks/useInfinite'
import { useSocketEvent } from '../context/RealtimeContext'
import { useToast } from '../context/ToastContext'
import { mediaUrl } from '../utils/media'
import { timeAgo } from '../utils/time'
import api, { errorOf } from '../services/api'

const TEXT = { like: 'liked your post.', comment: 'commented on your post.', reply: 'replied to your comment.', mention: 'mentioned you.',
  follow: 'started following you.', follow_request: 'requested to follow you.', message: 'sent you a message.', story: 'viewed your story.' }

const target = (n) => {
  if (['like', 'comment', 'reply', 'mention'].includes(n.type)) return n.post ? `/p/${n.reference_id}` : null   // post gone or no longer visible
  if (n.type === 'message') return `/messages/${n.reference_id}`
  if (n.type === 'story') return '/'
  return `/u/${n.user.username}`
}
const bucket = (iso) => { const d = (Date.now() - new Date(iso)) / 864e5; return d < 1 ? 'Today' : d < 7 ? 'This week' : 'Earlier' }

function Row({ n, onRead }) {
  const nav = useNavigate()
  const toast = useToast()
  const [decision, setDecision] = useState(null)
  const href = target(n)
  const open = () => { if (!n.is_read) onRead(n); if (href) nav(href) }
  const decide = async (what) => {
    try { await api.post(`/follow-requests/${n.request_id}/${what}`); setDecision(what === 'approve' ? 'Approved' : 'Declined'); if (!n.is_read) onRead(n) }
    catch (e) { toast(errorOf(e).message, 'error') }
  }
  return (
    <li className={`flex items-center gap-3 rounded-xl px-3 py-3 ${n.is_read ? '' : 'bg-glint/[.07]'}`}>
      <Link to={`/u/${n.user.username}`} aria-label={`${n.user.username}'s profile`}><Avatar user={n.user} size={46} /></Link>
      <button onClick={open} disabled={!href} className="min-w-0 flex-1 text-left text-sm disabled:cursor-default">
        <b>{n.user.username}</b> {TEXT[n.type]} <span className="text-ink-soft dark:text-white/50">{timeAgo(n.created_at)}</span>
        {['like', 'comment', 'reply', 'mention'].includes(n.type) && !n.post && <span className="block text-xs text-ink-soft dark:text-white/50">This post isn't available anymore.</span>}
      </button>
      {n.type === 'follow_request' && n.request_id && !decision && (<>
        <button onClick={() => decide('approve')} className="btn-primary !px-3 !py-1.5">Approve</button>
        <button onClick={() => decide('reject')} className="btn border border-black/10 !px-3 !py-1.5 dark:border-white/15">Decline</button>
      </>)}
      {decision && <span className="text-sm text-ink-soft">{decision}</span>}
      {n.type === 'follow' && !n.following && <FollowButton user={{ id: n.user.id }} />}
      {n.post?.thumb && (
        <Link to={`/p/${n.post.id}`} onClick={() => !n.is_read && onRead(n)} aria-label="Open post" className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-black/10">
          {n.post.thumb_type === 'video' ? <><video src={`${mediaUrl(n.post.thumb)}#t=0.1`} preload="metadata" muted className="h-full w-full object-cover" /><Play size={14} fill="white" className="absolute inset-0 m-auto text-white" /></> : <img src={mediaUrl(n.post.thumb)} alt="" className="h-full w-full object-cover" />}
        </Link>
      )}
    </li>
  )
}

export default function Notifications() {
  const toast = useToast()
  const { items, setItems, loading, done, error, sentinel, reload } = useInfinite(async (cursor) => {
    const { data } = await api.get('/notifications', { params: cursor ? { cursor } : {} })
    return { items: data.notifications, next: data.next_cursor }
  })
  useSocketEvent('notification:new', () => reload())     // a new one arrived while this page is open

  const read = (n) => { setItems((l) => l.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))); api.put(`/notifications/${n.id}/read`).catch(() => {}) }
  const readAll = async () => {
    try { await api.put('/notifications/read-all'); setItems((l) => l.map((x) => ({ ...x, is_read: true }))); toast('All caught up') }
    catch (e) { toast(errorOf(e).message, 'error') }
  }
  const groups = ['Today', 'This week', 'Earlier'].map((g) => [g, items.filter((n) => bucket(n.created_at) === g)]).filter(([, l]) => l.length)
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Notifications</h1>
        <button onClick={readAll} disabled={!items.some((n) => !n.is_read)} className="text-sm font-semibold text-glint disabled:opacity-40">Mark all as read</button>
      </div>
      {groups.map(([g, list]) => (
        <section key={g} className="mb-4" aria-label={g}><h2 className="mb-1 px-3 text-sm font-semibold text-ink-soft dark:text-white/60">{g}</h2><ul>{list.map((n) => <Row key={n.id} n={n} onRead={read} />)}</ul></section>
      ))}
      {loading && [0, 1, 2, 3].map((i) => <div key={i} className="flex animate-pulse items-center gap-3 px-3 py-3"><div className="h-11 w-11 rounded-full bg-black/10 dark:bg-white/10" /><div className="h-3 w-56 rounded bg-black/10 dark:bg-white/10" /></div>)}
      {!loading && !error && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-black/15 px-6 py-16 text-center dark:border-white/15"><Bell className="mx-auto mb-3" size={32} /><h2 className="font-display text-xl font-extrabold">No notifications yet</h2><p className="mt-1 text-sm text-ink-soft dark:text-white/60">Likes, comments, follows and mentions show up here.</p></div>
      )}
      {error && <p className="py-6 text-center text-sm text-red-500">{error}</p>}
      {!done && <div ref={sentinel} className="h-4" />}
    </div>
  )
}
