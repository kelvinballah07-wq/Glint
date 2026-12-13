import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, Clapperboard, Heart, MessageCircle, Pause, Send, Volume2, VolumeX } from 'lucide-react'
import Avatar from '../components/Avatar'
import FollowButton from '../components/FollowButton'
import Modal from '../components/Modal'
import SharePostModal from '../components/SharePostModal'
import CommentsPanel from '../components/CommentsPanel'
import { RichText } from '../utils/text'
import { mediaUrl } from '../utils/media'
import useInfinite from '../hooks/useInfinite'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

function Reel({ initial, muted, toggleMute, openComments, commentDelta }) {
  const { user: me } = useAuth()
  const toast = useToast()
  const [post, setPost] = useState(initial)
  const [playing, setPlaying] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const box = useRef(null), vid = useRef(null)
  const media = post.media.find((m) => m.type === 'video')

  useEffect(() => { setPost((p) => ({ ...p, comment_count: Math.max(0, initial.comment_count + (commentDelta[p.id] || 0)) })) }, [commentDelta]) // eslint-disable-line
  useEffect(() => {                                   // play only the reel that's on screen
    const io = new IntersectionObserver(([e]) => {
      const v = vid.current; if (!v) return
      if (e.isIntersecting && e.intersectionRatio > 0.7) v.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
      else { v.pause(); setPlaying(false) }
    }, { threshold: [0, 0.7] })
    io.observe(box.current); return () => io.disconnect()
  }, [])
  useEffect(() => { if (vid.current) vid.current.muted = muted }, [muted])

  const tap = () => { const v = vid.current; if (v.paused) { v.play(); setPlaying(true) } else { v.pause(); setPlaying(false) } }
  const like = async () => {
    const was = post.liked
    setPost((p) => ({ ...p, liked: !was, like_count: p.like_count + (was ? -1 : 1) }))
    try { await api[was ? 'delete' : 'post'](`/posts/${post.id}/like`) } catch { setPost((p) => ({ ...p, liked: was, like_count: p.like_count + (was ? 1 : -1) })); toast("Couldn't update your like.", 'error') }
  }
  const save = async () => {
    const was = post.saved; setPost((p) => ({ ...p, saved: !was }))
    try { await api[was ? 'delete' : 'post'](`/posts/${post.id}/save`); toast(was ? 'Removed from saved' : 'Saved') } catch { setPost((p) => ({ ...p, saved: was })) }
  }
  const rail = 'flex flex-col items-center gap-1 text-xs font-semibold text-white drop-shadow'
  return (
    <section ref={box} className="relative h-full snap-start snap-always overflow-hidden bg-black" aria-label={`Reel by ${post.user.username}`}>
      <video ref={vid} src={mediaUrl(media.url)} loop playsInline muted={muted} preload="metadata" onClick={tap} className="h-full w-full cursor-pointer object-contain" />
      {!playing && <button onClick={tap} aria-label="Play" className="absolute inset-0 m-auto grid h-16 w-16 place-items-center rounded-full bg-black/40 text-white"><Pause size={28} className="rotate-90" /></button>}
      <button onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'} className="absolute right-3 top-3 rounded-full bg-black/50 p-2 text-white">{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
      <div className="absolute bottom-24 right-3 flex flex-col items-center gap-5 md:bottom-6">
        <button onClick={like} aria-pressed={post.liked} aria-label={post.liked ? 'Unlike' : 'Like'} className={rail}><Heart size={28} className={post.liked ? 'fill-red-500 text-red-500' : ''} />{post.like_count}</button>
        <button onClick={() => openComments(post)} aria-label="Comments" className={rail}><MessageCircle size={28} />{post.comment_count}</button>
        <button onClick={() => setShareOpen(true)} aria-label="Share" className={rail}><Send size={26} />Share</button>
        <button onClick={save} aria-pressed={post.saved} aria-label={post.saved ? 'Unsave' : 'Save'} className={rail}><Bookmark size={27} className={post.saved ? 'fill-white' : ''} /></button>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pb-24 pr-20 pt-16 text-white md:pb-6">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <Link to={`/u/${post.user.username}`}><Avatar user={post.user} size={36} /></Link>
          <Link to={`/u/${post.user.username}`} className="text-sm font-semibold">{post.user.username}</Link>
          {post.user.id !== me.id && !post.user.following && <FollowButton user={post.user} className="!border-white/60 !bg-transparent !py-1 !text-white" />}
        </div>
        {post.caption && <p onClick={() => setExpanded((x) => !x)} className={`pointer-events-auto mt-2 cursor-pointer text-sm ${expanded ? '' : 'line-clamp-2'}`}><RichText text={post.caption} /></p>}
      </div>
      {shareOpen && <SharePostModal postId={post.id} onClose={() => setShareOpen(false)} />}
    </section>
  )
}

export default function Reels() {
  const [muted, setMuted] = useState(true)
  const [sheet, setSheet] = useState(null)
  const [delta, setDelta] = useState({})
  const { items, loading, done, error, sentinel } = useInfinite(async (cursor) => {
    const { data } = await api.get('/reels', { params: cursor ? { cursor } : {} })
    return { items: data.posts, next: data.next_cursor }
  })
  const bump = useCallback((d) => { setDelta((x) => ({ ...x, [sheet.id]: (x[sheet.id] || 0) + d })) }, [sheet])
  return (
    <div className="mx-auto h-[calc(100dvh-8.5rem)] max-w-[440px] snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-2xl bg-black md:h-[calc(100dvh-4rem)]" aria-label="Reels">
      {items.map((p) => <div key={p.id} className="h-full"><Reel initial={p} muted={muted} toggleMute={() => setMuted((m) => !m)} openComments={setSheet} commentDelta={delta} /></div>)}
      {loading && <div className="grid h-full place-items-center text-white/70"><div className="h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent" /></div>}
      {!loading && items.length === 0 && (
        <div className="grid h-full place-items-center px-8 text-center text-white"><div><Clapperboard className="mx-auto mb-3" size={36} /><h1 className="font-display text-2xl font-extrabold">No reels yet</h1><p className="mt-2 text-sm text-white/70">Share a video from Create and it will show up here.</p><Link to="/create" className="btn-primary mt-5">Create a video post</Link></div></div>
      )}
      {error && <p className="p-6 text-center text-sm text-red-400">{error}</p>}
      {!done && <div ref={sentinel} className="h-px" />}
      {sheet && <Modal title="Comments" onClose={() => setSheet(null)}><div className="flex h-[55vh] flex-col"><CommentsPanel postId={sheet.id} onCountChange={bump} /></div></Modal>}
    </div>
  )
}
