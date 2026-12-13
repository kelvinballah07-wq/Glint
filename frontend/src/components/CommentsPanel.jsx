import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import Avatar from './Avatar'
import { RichText } from '../utils/text'
import { timeAgo } from '../utils/time'
import api, { errorOf } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

function Item({ c, canDelete, onReply, onDelete, reply = false }) {
  return (
    <div className="flex gap-3">
      <Link to={`/u/${c.user.username}`}><Avatar user={c.user} size={reply ? 28 : 34} /></Link>
      <div className="min-w-0 flex-1">
        <p className="text-sm break-words"><Link to={`/u/${c.user.username}`} className="mr-1.5 font-semibold">{c.user.username}</Link><RichText text={c.content} /></p>
        <div className="mt-1 flex items-center gap-3 text-xs text-ink-soft dark:text-white/50">
          <span>{timeAgo(c.created_at)}</span>
          <button onClick={() => onReply(c)} className="font-semibold hover:text-ink dark:hover:text-white">Reply</button>
          {canDelete && <button onClick={() => onDelete(c)} aria-label="Delete comment" className="hover:text-red-500"><Trash2 size={14} /></button>}
        </div>
      </div>
    </div>
  )
}

export default function CommentsPanel({ postId, onCountChange, autoFocus = false }) {
  const { user: me } = useAuth()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [busy, setBusy] = useState(false)
  const input = useRef(null)

  useEffect(() => { api.get(`/posts/${postId}/comments`).then((r) => setData(r.data)).catch((e) => toast(errorOf(e).message, 'error')) }, [postId]) // eslint-disable-line

  const submit = async (e) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    try {
      const { data: r } = await api.post(`/posts/${postId}/comments`, { content: text, parent_comment_id: replyTo?.id })
      setData((d) => {
        const c = r.comment
        if (!c.parent_comment_id) return { ...d, comments: [...d.comments, c] }
        return { ...d, comments: d.comments.map((t) => (t.id === c.parent_comment_id ? { ...t, replies: [...t.replies, c] } : t)) }
      })
      onCountChange?.(1); setText(''); setReplyTo(null)
    } catch (err) { toast(errorOf(err).message, 'error') } finally { setBusy(false) }
  }

  const remove = async (c) => {
    try {
      await api.delete(`/comments/${c.id}`)
      setData((d) => ({ ...d, comments: c.parent_comment_id ? d.comments.map((t) => ({ ...t, replies: t.replies.filter((r) => r.id !== c.id) })) : d.comments.filter((t) => t.id !== c.id) }))
      onCountChange?.(-(1 + (c.replies?.length || 0)))
    } catch (err) { toast(errorOf(err).message, 'error') }
  }
  const reply = (c) => { setReplyTo(c); setText(`@${c.user.username} `); input.current?.focus() }
  const canDel = (c) => data && (c.user.id === me.id || data.post_owner_id === me.id)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto py-1">
        {data === null ? <p className="text-sm text-ink-soft">Loading comments…</p> : data.comments.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-soft dark:text-white/60">No comments yet. Start the conversation.</p>
        ) : data.comments.map((c) => (
          <div key={c.id} className="space-y-3">
            <Item c={c} canDelete={canDel(c)} onReply={reply} onDelete={remove} />
            {c.replies.length > 0 && <div className="ml-11 space-y-3">{c.replies.map((r) => <Item key={r.id} c={r} reply canDelete={canDel(r)} onReply={reply} onDelete={remove} />)}</div>}
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="mt-3 border-t border-black/10 pt-3 dark:border-night-line">
        {replyTo && <p className="mb-2 flex items-center justify-between text-xs text-ink-soft dark:text-white/60">Replying to @{replyTo.user.username}<button type="button" onClick={() => { setReplyTo(null); setText('') }} className="font-semibold">Cancel</button></p>}
        <div className="flex items-center gap-2">
          <input ref={input} autoFocus={autoFocus} value={text} onChange={(e) => setText(e.target.value)} maxLength={2200} placeholder="Add a comment…" aria-label="Add a comment" className="input" />
          <button disabled={!text.trim() || busy} className="btn-primary">Post</button>
        </div>
      </form>
    </div>
  )
}
