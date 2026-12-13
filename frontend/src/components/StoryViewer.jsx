import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Pause, Play, Trash2, X } from 'lucide-react'
import Avatar from './Avatar'
import Modal from './Modal'
import UserListModal from './UserListModal'
import { mediaUrl } from '../utils/media'
import { timeAgo } from '../utils/time'
import api, { errorOf } from '../services/api'
import { useToast } from '../context/ToastContext'

const IMAGE_MS = 5000

export default function StoryViewer({ groups, startGroup, onClose, onViewed, onDeleted }) {
  const toast = useToast()
  const [g, setG] = useState(startGroup)
  const [s, setS] = useState(() => { const i = groups[startGroup].stories.findIndex((x) => !x.viewed); return i < 0 ? 0 : i })
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [panel, setPanel] = useState(null) // 'viewers' | 'delete'
  const videoRef = useRef(null)
  const group = groups[g], story = group?.stories[s]
  const frozen = paused || panel !== null

  const next = useCallback(() => {
    if (s < group.stories.length - 1) setS(s + 1)
    else if (g < groups.length - 1) { setG(g + 1); setS(0) }
    else onClose()
  }, [s, g, group, groups.length, onClose])
  const prev = () => { if (s > 0) setS(s - 1); else if (g > 0) { setG(g - 1); setS(groups[g - 1].stories.length - 1) } else setProgress(0) }

  useEffect(() => { setProgress(0) }, [g, s])
  useEffect(() => {                                  // record the view once per story
    if (!story || group.user.is_me) return
    api.post(`/stories/${story.id}/view`).catch(() => {})
    onViewed(story.id)
  }, [story?.id]) // eslint-disable-line

  useEffect(() => {                                  // image timer
    if (!story || story.media_type !== 'image' || frozen) return
    let raf, last = performance.now()
    const tick = (now) => { setProgress((p) => p + (now - last) / IMAGE_MS); last = now; raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [story?.id, frozen]) // eslint-disable-line
  useEffect(() => { if (progress >= 1) next() }, [progress]) // eslint-disable-line

  useEffect(() => { const v = videoRef.current; if (v) (frozen ? v.pause() : v.play().catch(() => {})) }, [frozen, story?.id])
  useEffect(() => {
    const onKey = (e) => { if (panel) return; if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') prev(); else if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p) } else if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey)
  })

  const remove = async () => {
    try {
      await api.delete(`/stories/${story.id}`); toast('Story deleted'); setPanel(null)
      onDeleted(story.id)
      if (group.stories.length === 1) { if (groups.length === 1) onClose(); else if (g < groups.length - 1) { /* next group shifts into this index */ setS(0) } else { setG(g - 1); setS(0) } }
      else if (s >= group.stories.length - 1) setS(s - 1)
    } catch (e) { toast(errorOf(e).message, 'error') }
  }
  if (!story) return null
  const u = group.user
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/90" role="dialog" aria-modal="true" aria-label={`${u.username}'s story`}>
      <div className="relative h-full w-full max-w-[440px] bg-black md:h-[92vh] md:overflow-hidden md:rounded-2xl">
        {story.media_type === 'video'
          ? <video ref={videoRef} key={story.id} src={mediaUrl(story.media_url)} autoPlay playsInline onEnded={next}
              onTimeUpdate={(e) => e.target.duration && setProgress(e.target.currentTime / e.target.duration)} className="h-full w-full object-contain" />
          : <img key={story.id} src={mediaUrl(story.media_url)} alt="" className="h-full w-full object-contain" />}
        {story.text_overlay && <p className="pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 text-center font-display text-3xl font-extrabold text-white [text-shadow:0_2px_12px_rgba(0,0,0,.7)]">{story.text_overlay}</p>}
        <button aria-label="Previous story" onClick={prev} className="absolute inset-y-16 left-0 w-1/3" />
        <button aria-label="Next story" onClick={next} className="absolute inset-y-16 right-0 w-1/3" />

        <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 to-transparent p-3 pb-8">
          <div className="flex gap-1" aria-hidden="true">
            {group.stories.map((x, i) => <div key={x.id} className="h-0.5 flex-1 overflow-hidden rounded bg-white/35"><div className="h-full bg-white" style={{ width: `${i < s ? 100 : i === s ? Math.min(progress, 1) * 100 : 0}%` }} /></div>)}
          </div>
          <div className="mt-3 flex items-center gap-2.5 text-white">
            <Link to={`/u/${u.username}`} onClick={onClose}><Avatar user={u} size={34} /></Link>
            <Link to={`/u/${u.username}`} onClick={onClose} className="text-sm font-semibold">{u.username}</Link>
            <span className="text-xs text-white/70">{timeAgo(story.created_at)}</span>
            <span className="flex-1" />
            <button onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Resume' : 'Pause'} className="rounded-full p-1.5 hover:bg-white/15">{paused ? <Play size={20} /> : <Pause size={20} />}</button>
            {u.is_me && <button onClick={() => setPanel('delete')} aria-label="Delete story" className="rounded-full p-1.5 hover:bg-white/15"><Trash2 size={20} /></button>}
            <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-white/15"><X size={22} /></button>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/70 to-transparent p-4 pt-10 text-white">
          {story.caption && <p className="text-sm">{story.caption}</p>}
          {u.is_me && <button onClick={() => setPanel('viewers')} className="flex items-center gap-1.5 text-sm font-medium"><Eye size={18} /> {story.view_count} {story.view_count === 1 ? 'view' : 'views'}</button>}
        </div>
      </div>
      {panel === 'viewers' && <UserListModal title="Viewed by" empty="No views yet." load={() => api.get(`/stories/${story.id}/viewers`).then((r) => r.data.viewers.map((v) => ({ ...v, is_me: true })))} onClose={() => setPanel(null)} />}
      {panel === 'delete' && (
        <Modal title="Delete this story?" onClose={() => setPanel(null)}>
          <p className="text-sm text-ink-soft dark:text-white/60">It disappears for everyone right away.</p>
          <div className="mt-5 flex justify-end gap-2"><button onClick={() => setPanel(null)} className="btn border border-black/10 dark:border-white/15">Keep story</button><button onClick={remove} className="btn bg-red-500 text-white hover:bg-red-600">Delete story</button></div>
        </Modal>
      )}
    </div>
  )
}
