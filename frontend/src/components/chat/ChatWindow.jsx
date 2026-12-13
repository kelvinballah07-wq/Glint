import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ImagePlus, Send, Trash2, X } from 'lucide-react'
import Avatar from '../Avatar'
import { OnlineDot } from './ConversationList'
import api, { errorOf } from '../../services/api'
import { mediaUrl } from '../../utils/media'
import { timeAgo } from '../../utils/time'
import { useAuth } from '../../context/AuthContext'
import { useRealtime, useSocketEvent } from '../../context/RealtimeContext'
import { useToast } from '../../context/ToastContext'

const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dayLabel = (iso) => {
  const d = new Date(iso), t = new Date(), y = new Date(Date.now() - 864e5)
  return d.toDateString() === t.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
}
const STATUS = { sent: 'Sent', delivered: 'Delivered', read: 'Seen' }

function SharedPost({ id }) {
  const [post, setPost] = useState(undefined)
  useEffect(() => { api.get(`/posts/${id}`).then((r) => setPost(r.data.post)).catch(() => setPost(null)) }, [id])
  if (post === undefined) return <div className="h-24 w-56 animate-pulse rounded-xl bg-black/10 dark:bg-white/10" />
  if (post === null) return <div className="rounded-xl border border-dashed border-current/30 px-3 py-2 text-xs opacity-80">This post isn't available.</div>
  const m = post.media[0]
  return (
    <Link to={`/p/${post.id}`} className="block w-56 overflow-hidden rounded-xl bg-white text-ink dark:bg-night-raised dark:text-white">
      {m.type === 'video' ? <video src={`${mediaUrl(m.url)}#t=0.1`} muted preload="metadata" className="aspect-square w-full object-cover" /> : <img src={mediaUrl(m.url)} alt="" className="aspect-square w-full object-cover" />}
      <span className="block p-2.5 text-xs"><b>{post.user.username}</b> <span className="line-clamp-2">{post.caption}</span></span>
    </Link>
  )
}

function Bubble({ m, mine, statusLabel, onDelete }) {
  const tone = mine ? 'bg-glint text-white' : 'bg-black/[.06] dark:bg-white/10'
  return (
    <div className={`group flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      <div className={`flex max-w-[82%] items-center gap-1.5 ${mine ? 'flex-row-reverse' : ''}`}>
        <div className={`min-w-0 overflow-hidden rounded-2xl ${m.content || m.shared_post_id ? tone : ''} ${m.content ? 'px-3.5 py-2' : m.shared_post_id ? 'p-1.5' : ''}`} title={new Date(m.created_at).toLocaleString()}>
          {m.media_url && <a href={mediaUrl(m.media_url)} target="_blank" rel="noopener noreferrer"><img src={mediaUrl(m.media_url)} alt="Photo in chat" loading="lazy" className={`max-h-72 max-w-full rounded-2xl ${m.content ? 'mb-2' : ''}`} /></a>}
          {m.shared_post_id && <SharedPost id={m.shared_post_id} />}
          {m.content && <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p>}
        </div>
        {mine && <button onClick={() => onDelete(m)} aria-label="Delete message" className="rounded-full p-1.5 text-ink-soft opacity-0 hover:text-red-500 focus:opacity-100 group-hover:opacity-100"><Trash2 size={15} /></button>}
      </div>
      <span className="mt-0.5 px-1 text-[11px] text-ink-soft opacity-0 group-hover:opacity-100 dark:text-white/40">{clock(m.created_at)}</span>
      {statusLabel && <span className="px-1 text-[11px] text-ink-soft dark:text-white/50">{statusLabel}</span>}
    </div>
  )
}

export default function ChatWindow({ conversation, onBack }) {
  const { user: me } = useAuth()
  const toast = useToast()
  const { socket, presence } = useRealtime()
  const other = conversation.user, cid = conversation.id
  const [msgs, setMsgs] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState(null)
  const [typing, setTyping] = useState(false)
  const [sending, setSending] = useState(false)
  const list = useRef(null), stick = useRef(true), typingOff = useRef(null), idle = useRef(null), lastTyped = useRef(0)
  const online = presence[other.id]?.online ?? other.online
  const lastSeen = presence[other.id]?.last_seen_at ?? other.last_seen_at

  const markRead = useCallback(() => { api.post(`/conversations/${cid}/read`).catch(() => {}) }, [cid])
  const upsert = (m) => setMsgs((l) => (l.some((x) => x.id === m.id) ? l.map((x) => (x.id === m.id ? m : x)) : [...l, m]))

  useEffect(() => { api.get(`/messages/${cid}`).then((r) => { stick.current = true; setMsgs(r.data.messages); setHasMore(r.data.has_more); markRead() }).catch((e) => toast(errorOf(e).message, 'error')) }, [cid]) // eslint-disable-line
  useLayoutEffect(() => { const el = list.current; if (el && stick.current) el.scrollTop = el.scrollHeight }, [msgs, typing])
  useEffect(() => () => { clearTimeout(idle.current); clearTimeout(typingOff.current) }, [])

  useSocketEvent('message:new', (m) => {
    if (m.conversation_id !== cid || msgs === null) return
    upsert(m)
    if (m.sender_id !== me.id && document.visibilityState === 'visible') markRead()
    if (m.sender_id !== me.id) setTyping(false)
  })
  useSocketEvent('message:delivered', (d) => d.conversation_id === cid && setMsgs((l) => l?.map((m) => (d.ids.includes(m.id) && m.status === 'sent' ? { ...m, status: 'delivered' } : m))))
  useSocketEvent('message:read', (d) => d.conversation_id === cid && setMsgs((l) => l?.map((m) => (m.sender_id === me.id ? { ...m, status: 'read' } : m))))
  useSocketEvent('message:deleted', (d) => d.conversation_id === cid && setMsgs((l) => l?.filter((m) => m.id !== d.id)))
  useSocketEvent('typing', (d) => {
    if (d.conversation_id !== cid) return
    clearTimeout(typingOff.current); setTyping(d.is_typing)
    if (d.is_typing) typingOff.current = setTimeout(() => setTyping(false), 5000)
  })

  const stopTyping = () => { clearTimeout(idle.current); if (lastTyped.current) socket?.emit('typing', { conversation_id: cid, is_typing: false }); lastTyped.current = 0 }
  const onType = (e) => {
    setText(e.target.value)
    if (Date.now() - lastTyped.current > 2500) { socket?.emit('typing', { conversation_id: cid, is_typing: true }); lastTyped.current = Date.now() }
    clearTimeout(idle.current); idle.current = setTimeout(stopTyping, 2000)
  }
  const pick = (e) => {
    const f = e.target.files[0]; e.target.value = ''
    if (!f) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return toast('Photos must be JPEG, PNG or WEBP.', 'error')
    if (f.size > 10 * 1024 * 1024) return toast('Photos must be under 10 MB.', 'error')
    setPhoto({ file: f, url: URL.createObjectURL(f) })
  }
  const send = async () => {
    const content = text.trim()
    if ((!content && !photo) || sending) return
    setSending(true); stopTyping()
    const body = new FormData()
    body.append('conversation_id', cid); if (content) body.append('content', content); if (photo) body.append('media', photo.file)
    const keep = { text, photo }
    setText(''); setPhoto(null)
    try { const { data } = await api.post('/messages', body); stick.current = true; upsert(data.message) }
    catch (e) { toast(errorOf(e).message, 'error'); setText(keep.text); setPhoto(keep.photo) }   // nothing is lost on failure
    finally { setSending(false) }
  }
  const remove = async (m) => {
    try { await api.delete(`/messages/${m.id}`); setMsgs((l) => l.filter((x) => x.id !== m.id)) } catch (e) { toast(errorOf(e).message, 'error') }
  }
  const loadEarlier = async () => {
    const el = list.current, prev = el.scrollHeight
    try {
      const { data } = await api.get(`/messages/${cid}`, { params: { before: msgs[0].id } })
      stick.current = false; setMsgs((l) => [...data.messages, ...l]); setHasMore(data.has_more)
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - prev })
    } catch (e) { toast(errorOf(e).message, 'error') }
  }

  const lastMine = msgs ? [...msgs].reverse().find((m) => m.sender_id === me.id)?.id : null
  const status = typing ? 'typing…' : online ? 'Active now' : lastSeen ? `Active ${timeAgo(lastSeen)} ago` : ''
  return (
    <>
      <header className="flex items-center gap-3 border-b border-black/10 px-4 py-3 dark:border-night-line">
        <button onClick={onBack} aria-label="Back to conversations" className="rounded-full p-1.5 hover:bg-black/5 md:hidden dark:hover:bg-white/10"><ArrowLeft size={22} /></button>
        <Link to={`/u/${other.username}`} className="relative"><Avatar user={other} size={40} /><OnlineDot on={online} /></Link>
        <div className="min-w-0 leading-tight">
          <Link to={`/u/${other.username}`} className="block truncate text-sm font-semibold">{other.username}</Link>
          <span className={`block text-xs ${typing ? 'text-glint' : 'text-ink-soft dark:text-white/50'}`} aria-live="polite">{status}</span>
        </div>
      </header>

      <div ref={list} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }} className="flex-1 space-y-1.5 overflow-y-auto px-4 py-4" role="log" aria-label="Messages">
        {msgs === null ? <p className="py-10 text-center text-sm text-ink-soft">Loading…</p> : (<>
          {hasMore && <button onClick={loadEarlier} className="mx-auto block rounded-full border border-black/10 px-4 py-1.5 text-xs font-semibold dark:border-white/15">Load earlier messages</button>}
          {msgs.length === 0 && <div className="py-16 text-center"><Avatar user={other} size={72} className="mx-auto" /><p className="mt-3 font-semibold">{other.full_name}</p><p className="text-sm text-ink-soft dark:text-white/60">Say hello to @{other.username}.</p></div>}
          {msgs.map((m, i) => (
            <div key={m.id}>
              {(i === 0 || new Date(msgs[i - 1].created_at).toDateString() !== new Date(m.created_at).toDateString()) && <p className="my-3 text-center text-xs text-ink-soft dark:text-white/50">{dayLabel(m.created_at)}</p>}
              <Bubble m={m} mine={m.sender_id === me.id} statusLabel={m.id === lastMine ? STATUS[m.status] : null} onDelete={remove} />
            </div>
          ))}
          {typing && <div className="flex w-14 justify-center gap-1 rounded-2xl bg-black/[.06] py-3 dark:bg-white/10" aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-soft" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
        </>)}
      </div>

      <div className="border-t border-black/10 p-3 dark:border-night-line">
        {photo && <div className="relative mb-2 inline-block"><img src={photo.url} alt="Photo to send" className="h-20 rounded-xl" /><button onClick={() => setPhoto(null)} aria-label="Remove photo" className="absolute -right-2 -top-2 rounded-full bg-black p-1 text-white"><X size={12} /></button></div>}
        <div className="flex items-end gap-2">
          <label className="cursor-pointer rounded-full p-2.5 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Attach a photo"><ImagePlus size={22} /><input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="sr-only" /></label>
          <textarea value={text} onChange={onType} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} rows={1} maxLength={2000} placeholder="Message…" aria-label="Message" className="input max-h-32 resize-none !rounded-2xl" />
          <button onClick={send} disabled={sending || (!text.trim() && !photo)} aria-label="Send message" className="btn-primary !rounded-full !p-2.5"><Send size={18} /></button>
        </div>
      </div>
    </>
  )
}
