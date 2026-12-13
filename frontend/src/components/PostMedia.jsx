import { useState } from 'react'
import { ChevronLeft, ChevronRight, Heart, ImageOff } from 'lucide-react'
import { mediaUrl } from '../utils/media'

export default function PostMedia({ media, onDoubleLike }) {
  const [i, setI] = useState(0)
  const [burst, setBurst] = useState(false)
  const [broken, setBroken] = useState({})
  const m = media[i]
  const dbl = () => { onDoubleLike?.(); setBurst(true); setTimeout(() => setBurst(false), 700) }
  return (
    <div className="relative select-none overflow-hidden bg-black/5 dark:bg-white/5" onDoubleClick={dbl}>
      {broken[m.id] ? (
        <div className="grid aspect-square place-items-center px-6 text-center text-sm text-ink-soft dark:text-white/60"><div><ImageOff className="mx-auto mb-2" size={28} />This {m.type === 'video' ? 'video' : 'photo'} can't be loaded right now.</div></div>
      ) : m.type === 'video'
        ? <video key={m.id} src={mediaUrl(m.url)} controls playsInline preload="metadata" onError={() => setBroken((b) => ({ ...b, [m.id]: true }))} className="max-h-[680px] w-full bg-black object-contain" />
        : <img key={m.id} src={mediaUrl(m.url)} alt="" loading="lazy" draggable="false" onError={() => setBroken((b) => ({ ...b, [m.id]: true }))} className="max-h-[680px] w-full object-contain" />}
      {burst && <Heart size={96} fill="white" className="pointer-events-none absolute inset-0 m-auto animate-ping text-white drop-shadow-lg" />}
      {media.length > 1 && (<>
        {i > 0 && <button aria-label="Previous" onClick={() => setI(i - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white"><ChevronLeft size={18} /></button>}
        {i < media.length - 1 && <button aria-label="Next" onClick={() => setI(i + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white"><ChevronRight size={18} /></button>}
        <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">{media.map((_, k) => <span key={k} className={`h-1.5 w-1.5 rounded-full ${k === i ? 'bg-glint' : 'bg-white/70'}`} />)}</div>
      </>)}
    </div>
  )
}
