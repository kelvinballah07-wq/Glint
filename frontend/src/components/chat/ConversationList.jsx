import { Link } from 'react-router-dom'
import { SquarePen } from 'lucide-react'
import Avatar from '../Avatar'
import { timeAgo } from '../../utils/time'
import { useAuth } from '../../context/AuthContext'
import { useRealtime } from '../../context/RealtimeContext'

export function OnlineDot({ on }) {
  return on ? <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-night" title="Active now" /> : null
}

export function preview(m, meId) {
  if (!m) return 'Say hello'
  const body = m.content || (m.media_url ? 'Sent a photo' : m.shared_post_id ? 'Shared a post' : '')
  return (m.sender_id === meId ? 'You: ' : '') + body
}

export default function ConversationList({ convs, activeId, onNew }) {
  const { user: me } = useAuth()
  const { presence } = useRealtime()
  return (
    <>
      <div className="flex items-center justify-between border-b border-black/10 px-5 py-4 dark:border-night-line">
        <h1 className="font-display text-xl font-extrabold">{me.username}</h1>
        <button onClick={onNew} aria-label="New message" className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"><SquarePen size={22} /></button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {convs === null ? [...Array(5)].map((_, i) => <div key={i} className="flex animate-pulse items-center gap-3 px-5 py-3"><div className="h-12 w-12 rounded-full bg-black/10 dark:bg-white/10" /><div className="flex-1 space-y-2"><div className="h-3 w-24 rounded bg-black/10 dark:bg-white/10" /><div className="h-3 w-40 rounded bg-black/10 dark:bg-white/10" /></div></div>)
          : convs.length === 0 ? (
            <div className="px-6 py-16 text-center"><p className="font-semibold">No messages yet</p><p className="mt-1 text-sm text-ink-soft dark:text-white/60">Start a conversation with someone you follow.</p><button onClick={onNew} className="btn-primary mt-4">Send a message</button></div>
          ) : convs.map((c) => {
            const online = presence[c.user.id]?.online ?? c.user.online
            const unread = c.unread > 0 && c.id !== activeId
            return (
              <Link key={c.id} to={`/messages/${c.id}`} className={`flex items-center gap-3 px-5 py-3 hover:bg-black/5 dark:hover:bg-white/5 ${c.id === activeId ? 'bg-black/5 dark:bg-white/10' : ''}`}>
                <span className="relative"><Avatar user={c.user} size={48} /><OnlineDot on={online} /></span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${unread ? 'font-bold' : 'font-medium'}`}>{c.user.username}</span>
                  <span className={`block truncate text-sm ${unread ? 'font-semibold' : 'text-ink-soft dark:text-white/60'}`}>{preview(c.last_message, me.id)} {c.last_message && <span className="font-normal text-ink-soft dark:text-white/50">· {timeAgo(c.last_message.created_at)}</span>}</span>
                </span>
                {unread && <span className="h-2.5 w-2.5 rounded-full bg-glint" aria-label={`${c.unread} unread`} />}
              </Link>
            )
          })}
      </div>
    </>
  )
}
