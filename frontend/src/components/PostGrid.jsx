import { Link } from 'react-router-dom'
import { Copy, Heart, MessageCircle, Play } from 'lucide-react'
import { mediaUrl } from '../utils/media'

export default function PostGrid({ posts, cols = 3 }) {
  return (
    <div className={`grid gap-1 ${cols === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
      {posts.map((p) => {
        const m = p.media[0]
        return (
          <Link key={p.id} to={`/p/${p.id}`} aria-label={`Open post by ${p.user.username}`} className="group relative aspect-square overflow-hidden bg-black/10 dark:bg-white/10">
            {m.type === 'video' ? <video src={`${mediaUrl(m.url)}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" /> : <img src={mediaUrl(m.url)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} className="h-full w-full object-cover" />}
            {p.media.length > 1 ? <Copy size={18} className="absolute right-2 top-2 text-white drop-shadow" /> : m.type === 'video' && <Play size={18} fill="white" className="absolute right-2 top-2 text-white drop-shadow" />}
            <div className="absolute inset-0 hidden items-center justify-center gap-5 bg-black/40 text-sm font-semibold text-white group-hover:flex group-focus-visible:flex">
              <span className="flex items-center gap-1.5"><Heart size={18} fill="white" /> {p.like_count}</span>
              <span className="flex items-center gap-1.5"><MessageCircle size={18} fill="white" /> {p.comment_count}</span>
            </div>
          </Link>
        )
      })}
    </div>
  )
}
