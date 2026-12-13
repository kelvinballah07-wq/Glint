import { useEffect, useState } from 'react'
import Modal from './Modal'
import Field from './Field'
import api, { errorOf } from '../services/api'
import { useToast } from '../context/ToastContext'

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4']

export default function StoryComposer({ onClose, onCreated }) {
  const toast = useToast()
  const [file, setFile] = useState(null)
  const [url, setUrl] = useState('')
  const [overlay, setOverlay] = useState('')
  const [caption, setCaption] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(null)
  useEffect(() => () => url && URL.revokeObjectURL(url), [url])

  const pick = (e) => {
    const f = e.target.files[0]; e.target.value = ''
    if (!f) return
    setError('')
    if (!TYPES.includes(f.type)) return setError('Use a JPEG, PNG or WEBP photo, or an MP4 video.')
    const video = f.type === 'video/mp4'
    if (f.size > (video ? 30 : 10) * 1024 * 1024) return setError(video ? 'Videos must be under 30 MB.' : 'Photos must be under 10 MB.')
    const u = URL.createObjectURL(f)
    if (video) {                                    // stories are short: reject long clips before uploading
      const v = document.createElement('video'); v.preload = 'metadata'
      v.onloadedmetadata = () => { if (v.duration > 30) { setError('Story videos can be up to 30 seconds.'); URL.revokeObjectURL(u) } else { setFile(f); setUrl(u) } }
      v.onerror = () => { setError("This video can't be played. Try another file."); URL.revokeObjectURL(u) }
      v.src = u
    } else { setFile(f); setUrl(u) }
  }

  const share = async () => {
    const body = new FormData()
    body.append('media', file); body.append('caption', caption); body.append('text_overlay', overlay)
    setProgress(0); setError('')
    try {
      await api.post('/stories', body, { onUploadProgress: (e) => setProgress(Math.round((e.loaded / (e.total || 1)) * 100)) })
      toast('Story shared'); onCreated(); onClose()
    } catch (e) { setError(errorOf(e).message); setProgress(null) }
  }

  return (
    <Modal title="New story" onClose={onClose}>
      {!file ? (
        <label className="grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-black/15 px-6 py-14 text-center hover:border-glint dark:border-white/15">
          <span className="font-semibold">Choose a photo or video</span>
          <span className="mt-1 text-sm text-ink-soft dark:text-white/60">JPEG, PNG, WEBP or MP4 up to 30 seconds</span>
          <input type="file" accept={TYPES.join(',')} onChange={pick} className="sr-only" />
        </label>
      ) : (
        <div className="space-y-4">
          <div className="relative mx-auto aspect-[9/16] max-h-[52vh] overflow-hidden rounded-2xl bg-black">
            {file.type === 'video/mp4' ? <video src={url} muted loop autoPlay playsInline className="h-full w-full object-contain" /> : <img src={url} alt="Story preview" className="h-full w-full object-contain" />}
            {overlay && <p className="absolute inset-x-4 top-1/2 -translate-y-1/2 text-center font-display text-2xl font-extrabold text-white [text-shadow:0_2px_12px_rgba(0,0,0,.7)]">{overlay}</p>}
            {caption && <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 p-3 pt-8 text-sm text-white">{caption}</p>}
          </div>
          <Field label="Text on the story" value={overlay} onChange={(e) => setOverlay(e.target.value)} maxLength={200} />
          <Field label="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} />
          {progress !== null && <div className="h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" role="progressbar" aria-valuenow={progress}><div className="h-full bg-glint transition-all" style={{ width: `${progress}%` }} /></div>}
          <div className="flex justify-between gap-2"><button onClick={() => { setFile(null); setUrl('') }} disabled={progress !== null} className="btn border border-black/10 dark:border-white/15">Choose another</button><button onClick={share} disabled={progress !== null} className="btn-primary">{progress !== null ? `Uploading ${progress}%` : 'Share story'}</button></div>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-red-500" role="alert">{error}</p>}
    </Modal>
  )
}
