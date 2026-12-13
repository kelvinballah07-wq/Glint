import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Bookmark, Heart, Lock, MessageCircle, MoreHorizontal, Send } from 'lucide-react'
import Avatar from './Avatar'
import Modal from './Modal'
import PostMedia from './PostMedia'
import UserListModal from './UserListModal'
import SharePostModal from './SharePostModal'
import { RichText } from '../utils/text'
import { timeAgo, fullDate } from '../utils/time'
import api, { errorOf } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export default function PostCard({ post: initial, onDeleted, detail = false }) {
  const { user: me } = useAuth()
  const toast = useToast()
  const [post, setPost] = useState(initial)
  const [menu, setMenu] = useState(false)
  const [modal, setModal] = useState(null) // 'likes' | 'delete' | 'report'
  const [editing, setEditing] = useState(false)
  const [caption, setCaption] = useState('')
  const [reason, setReason] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const menuRef = useRef(null)
  const mine = post.user.id === me.id

  useEffect(() => {
    if (!menu) return
    const close = (e) => (e.type === 'keydown' ? e.key === 'Escape' : !menuRef.current?.contains(e.target)) && setMenu(false)
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [menu])

  const setLike = (liked, delta) => setPost((p) => ({ ...p, liked, like_count: p.like_count + delta }))
  const toggleLike = async (forceLike = false) => {
    const was = post.liked
    if (forceLike && was) return
    setLike(!was, was ? -1 : 1)
    try { const { data } = await api[was ? 'delete' : 'post'](`/posts/${post.id}/like`); setPost((p) => ({ ...p, liked: data.liked, like_count: data.like_count })) }
    catch { setLike(was, was ? 1 : -1); toast("Couldn't update your like. Try again.", 'error') }
  }
  const toggleSave = async () => {
    const was = post.saved
    setPost((p) => ({ ...p, saved: !was }))
    try { await api[was ? 'delete' : 'post'](`/posts/${post.id}/save`); toast(was ? 'Removed from saved' : 'Saved') }
    catch { setPost((p) => ({ ...p, saved: was })); toast("Couldn't update saved posts.", 'error') }
  }
  const share = async () => {
    const url = `${location.origin}/p/${post.id}`
    try {
      if (navigator.share) await navigator.share({ url, title: `${post.user.username} on Glint` })
      else { await navigator.clipboard.writeText(url); toast('Link copied') }
    } catch (e) { if (e.name !== 'AbortError') toast("Couldn't share this post.", 'error') }
  }
  const del = async () => {
    setBusy(true)
    try { await api.delete(`/posts/${post.id}`); toast('Post deleted'); onDeleted?.(post.id) }
    catch (e) { toast(errorOf(e).message, 'error'); setBusy(false) }
  }
  const sendReport = async () => {
    setBusy(true)
    try { await api.post(`/posts/${post.id}/report`, { reason }); toast('Thanks. We will review this post.'); setModal(null); setReason('') }
    catch (e) { toast(errorOf(e).message, 'error') } finally { setBusy(false) }
  }
  const saveCaption = async () => {
    setBusy(true)
    try { const { data } = await api.put(`/posts/${post.id}`, { caption }); setPost((p) => ({ ...p, caption: data.post.caption })); setEditing(false); toast('Caption updated') }
    catch (e) { toast(errorOf(e).message, 'error') } finally { setBusy(false) }
  }
  const postComment = async (e) => {
    e.preventDefault()
    if (!comment.trim()) return
    setBusy(true)
    try { await api.post(`/posts/${post.id}/comments`, { content: comment }); setPost((p) => ({ ...p, comment_count: p.comment_count + 1 })); setComment(''); toast('Comment posted') }
    catch (err) { toast(errorOf(err).message, 'error') } finally { setBusy(false) }
  }

  const act = 'rounded-full p-1.5 hover:bg-black/5 dark:hover:bg-white/10'
  const item = 'block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10'
  return (
    <article className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-night-line dark:bg-night">
      <header className="flex items-center gap-3 px-4 py-3">
        <Link to={`/u/${post.user.username}`}><Avatar user={post.user} size={38} /></Link>
        <div className="min-w-0 flex-1 leading-tight">
          <Link to={`/u/${post.user.username}`} className="flex items-center gap-1 text-sm font-semibold">{post.user.username}{!!post.user.is_verified && <BadgeCheck size={14} className="text-glint" aria-label="Verified" />}</Link>
          {post.location && <p className="truncate text-xs text-ink-soft dark:text-white/50">{post.location}</p>}
        </div>
        {mine && post.visibility === 'followers' && <span title="Followers only" className="text-ink-soft dark:text-white/50"><Lock size={14} /></span>}
        <Link to={`/p/${post.id}`} title={fullDate(post.created_at)} className="text-xs text-ink-soft dark:text-white/50">{timeAgo(post.created_at)}</Link>
        <div ref={menuRef} className="relative">
          <button onClick={() => setMenu((m) => !m)} aria-label="Post options" aria-expanded={menu} className={act}><MoreHorizontal size={20} /></button>
          {menu && (
            <div role="menu" className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-black/10 bg-white p-1.5 shadow-xl dark:border-night-line dark:bg-night-raised">
              {mine ? (<>
                <button role="menuitem" className={item} onClick={() => { setCaption(post.caption || ''); setEditing(true); setMenu(false) }}>Edit caption</button>
                <button role="menuitem" className={`${item} text-red-500`} onClick={() => { setModal('delete'); setMenu(false) }}>Delete post</button>
              </>) : <button role="menuitem" className={item} onClick={() => { setModal('report'); setMenu(false) }}>Report post</button>}
              <button role="menuitem" className={item} onClick={() => { share(); setMenu(false) }}>Copy link</button>
            </div>
          )}
        </div>
      </header>

      <PostMedia media={post.media} onDoubleLike={() => toggleLike(true)} />

      <div className="px-4 pb-4 pt-2.5">
        <div className="-ml-1.5 flex items-center">
          <button onClick={() => toggleLike()} aria-label={post.liked ? 'Unlike' : 'Like'} aria-pressed={post.liked} className={act}><Heart size={26} className={post.liked ? 'fill-red-500 text-red-500' : ''} /></button>
          <Link to={`/p/${post.id}`} aria-label="Comment" className={act}><MessageCircle size={26} /></Link>
          <button onClick={() => setModal('share')} aria-label="Share" className={act}><Send size={25} /></button>
          <button onClick={toggleSave} aria-label={post.saved ? 'Unsave' : 'Save'} aria-pressed={post.saved} className={`${act} ml-auto`}><Bookmark size={26} className={post.saved ? 'fill-current' : ''} /></button>
        </div>
        <button onClick={() => post.like_count > 0 && setModal('likes')} className="mt-1 text-sm font-semibold">{post.like_count} {post.like_count === 1 ? 'like' : 'likes'}</button>

        {editing ? (
          <div className="mt-2 space-y-2">
            <textarea value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} rows={3} className="input" aria-label="Caption" />
            <div className="flex gap-2"><button onClick={saveCaption} disabled={busy} className="btn-primary !py-1.5">Save</button><button onClick={() => setEditing(false)} className="btn border border-black/10 !py-1.5 dark:border-white/15">Cancel</button></div>
          </div>
        ) : post.caption && <p className="mt-1 whitespace-pre-wrap break-words text-sm"><Link to={`/u/${post.user.username}`} className="mr-1.5 font-semibold">{post.user.username}</Link><RichText text={post.caption} /></p>}
        {post.tagged.length > 0 && <p className="mt-1 text-xs text-ink-soft dark:text-white/50">With {post.tagged.map((t, i) => <span key={t.id}>{i > 0 && ', '}<Link to={`/u/${t.username}`} className="font-medium text-glint">@{t.username}</Link></span>)}</p>}

        {!detail && (<>
          {post.comment_count > 0 && <Link to={`/p/${post.id}`} className="mt-1.5 block text-sm text-ink-soft dark:text-white/50">View {post.comment_count === 1 ? '1 comment' : `all ${post.comment_count} comments`}</Link>}
          <form onSubmit={postComment} className="mt-3 flex items-center gap-2 border-t border-black/10 pt-3 dark:border-night-line">
            <input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2200} placeholder="Add a comment…" aria-label="Add a comment" className="flex-1 bg-transparent text-sm placeholder:text-ink-soft focus:outline-none dark:placeholder:text-white/40" />
            {comment.trim() && <button disabled={busy} className="text-sm font-semibold text-glint">Post</button>}
          </form>
        </>)}
      </div>

      {modal === 'share' && <SharePostModal postId={post.id} onClose={() => setModal(null)} />}
      {modal === 'likes' && <UserListModal title="Likes" load={() => api.get(`/posts/${post.id}/likes`).then((r) => r.data.users)} onClose={() => setModal(null)} />}
      {modal === 'delete' && (
        <Modal title="Delete this post?" onClose={() => setModal(null)}>
          <p className="text-sm text-ink-soft dark:text-white/60">This removes the post, its photos, likes and comments. You can't undo this.</p>
          <div className="mt-5 flex justify-end gap-2"><button onClick={() => setModal(null)} className="btn border border-black/10 dark:border-white/15">Keep post</button><button onClick={del} disabled={busy} className="btn bg-red-500 text-white hover:bg-red-600">Delete post</button></div>
        </Modal>
      )}
      {modal === 'report' && (
        <Modal title="Report post" onClose={() => setModal(null)}>
          <label className="block text-sm font-medium">What's wrong with this post?
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={4} className="input mt-2" placeholder="Spam, harassment, something else…" />
          </label>
          <div className="mt-4 flex justify-end"><button onClick={sendReport} disabled={busy || reason.trim().length < 3} className="btn-primary">Send report</button></div>
        </Modal>
      )}
    </article>
  )
}
