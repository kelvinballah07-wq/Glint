import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Crop, ImagePlus, Play, Trash2, X } from 'lucide-react'
import ImageEditor from '../components/ImageEditor'
import Avatar from '../components/Avatar'
import api, { errorOf } from '../services/api'
import { mediaUrl } from '../utils/media'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const IMG = ['image/jpeg', 'image/png', 'image/webp']
const ACCEPT = [...IMG, 'video/mp4'].join(',')
let uid = 0

function Drafts() {
  const toast = useToast()
  const nav = useNavigate()
  const [list, setList] = useState(null)
  useEffect(() => { api.get('/posts/drafts').then((r) => setList(r.data.posts)).catch(() => setList([])) }, [])
  if (!list?.length) return null
  const publish = async (p) => { try { await api.put(`/posts/${p.id}`, { visibility: 'public' }); toast('Draft published'); nav(`/p/${p.id}`) } catch (e) { toast(errorOf(e).message, 'error') } }
  const remove = async (p) => { try { await api.delete(`/posts/${p.id}`); setList((l) => l.filter((x) => x.id !== p.id)); toast('Draft deleted') } catch (e) { toast(errorOf(e).message, 'error') } }
  return (
    <section className="mt-10" aria-label="Drafts">
      <h2 className="mb-3 font-display text-xl font-extrabold">Drafts</h2>
      <ul className="space-y-3">{list.map((p) => (
        <li key={p.id} className="flex items-center gap-3 rounded-xl border border-black/10 p-3 dark:border-night-line">
          {p.media[0].type === 'video' ? <video src={`${mediaUrl(p.media[0].url)}#t=0.1`} muted className="h-14 w-14 rounded-lg object-cover" /> : <img src={mediaUrl(p.media[0].url)} alt="" className="h-14 w-14 rounded-lg object-cover" />}
          <p className="min-w-0 flex-1 truncate text-sm">{p.caption || <span className="text-ink-soft">No caption</span>}</p>
          <button onClick={() => publish(p)} className="btn-primary !py-1.5">Publish</button>
          <button onClick={() => remove(p)} aria-label="Delete draft" className="rounded-full p-2 text-ink-soft hover:text-red-500"><Trash2 size={18} /></button>
        </li>))}</ul>
    </section>
  )
}

export default function CreatePost() {
  const { user } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const [items, setItems] = useState([])
  const [sel, setSel] = useState(0)
  const [caption, setCaption] = useState('')
  const [location, setLocation] = useState('')
  const [visibility, setVisibility] = useState('public')
  const [tags, setTags] = useState([])
  const [tagQ, setTagQ] = useState('')
  const [tagRes, setTagRes] = useState([])
  const [editing, setEditing] = useState(false)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const [draftsKey, setDraftsKey] = useState(0)
  const drop = useRef(null)

  useEffect(() => { const q = tagQ.trim().replace(/^@/, ''); if (!q) return setTagRes([]); const t = setTimeout(() => api.get('/search', { params: { q, type: 'users', limit: 5 } }).then((r) => setTagRes(r.data.users.filter((x) => x.id !== user.id && !tags.some((y) => y.id === x.id)))).catch(() => {}), 250); return () => clearTimeout(t) }, [tagQ]) // eslint-disable-line
  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.url)), []) // eslint-disable-line

  const add = (files) => {
    setError('')
    const next = [...items]
    for (const f of files) {
      if (next.length >= 10) { setError('You can add up to 10 files per post.'); break }
      if (![...IMG, 'video/mp4'].includes(f.type)) { setError(`${f.name}: use JPEG, PNG, WEBP or MP4 files.`); continue }
      const video = f.type === 'video/mp4'
      if (f.size > (video ? 50 : 10) * 1024 * 1024) { setError(`${f.name} is too large (max ${video ? '50 MB for videos' : '10 MB for photos'}).`); continue }
      next.push({ id: ++uid, file: f, url: URL.createObjectURL(f), video })
    }
    setItems(next)
  }
  const removeAt = (i) => { URL.revokeObjectURL(items[i].url); setItems(items.filter((_, k) => k !== i)); setSel(Math.max(0, Math.min(sel, items.length - 2))) }
  const applyEdit = (file) => { const old = items[sel]; URL.revokeObjectURL(old.url); setItems(items.map((x, k) => (k === sel ? { ...x, file, url: URL.createObjectURL(file) } : x))); setEditing(false) }

  const submit = async (vis) => {
    setError('')
    const body = new FormData()
    items.forEach((i) => body.append('media', i.file))
    body.append('caption', caption); body.append('location', location); body.append('visibility', vis)
    body.append('tags', JSON.stringify(tags.map((t) => t.username)))
    setProgress(0)
    try {
      const { data } = await api.post('/posts', body, { onUploadProgress: (e) => setProgress(Math.round((e.loaded / (e.total || 1)) * 100)) })
      toast(vis === 'draft' ? 'Draft saved' : 'Post shared')
      if (vis === 'draft') { items.forEach((i) => URL.revokeObjectURL(i.url)); setItems([]); setSel(0); setCaption(''); setLocation(''); setTags([]); setProgress(null); setDraftsKey((k) => k + 1) }
      else nav(`/p/${data.post.id}`, { replace: true })
    } catch (e) { setError(errorOf(e).message); setProgress(null) }
  }

  const cur = items[sel]
  const busy = progress !== null
  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Create a post</h1>
      <div ref={drop} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add([...e.dataTransfer.files]) }} className="mt-5">
        {!cur ? (
          <label className="grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-black/15 px-6 py-20 text-center hover:border-glint dark:border-white/15">
            <ImagePlus size={36} className="mb-3 text-glint" />
            <span className="font-semibold">Drag photos and videos here, or click to choose</span>
            <span className="mt-1 text-sm text-ink-soft dark:text-white/60">JPEG, PNG, WEBP or MP4 · up to 10 files</span>
            <input type="file" multiple accept={ACCEPT} onChange={(e) => { add([...e.target.files]); e.target.value = '' }} className="sr-only" />
          </label>
        ) : (
          <div>
            <div className="relative overflow-hidden rounded-2xl bg-black">
              {cur.video ? <video key={cur.id} src={cur.url} controls playsInline className="max-h-[520px] w-full object-contain" /> : <img src={cur.url} alt="Selected media preview" className="max-h-[520px] w-full object-contain" />}
              {!cur.video && <button onClick={() => setEditing(true)} className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-sm font-medium text-white"><Crop size={16} /> Crop and adjust</button>}
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {items.map((it, i) => (
                <div key={it.id} className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg ${i === sel ? 'ring-2 ring-glint' : ''}`}>
                  <button onClick={() => setSel(i)} aria-label={`Show file ${i + 1}`} className="h-full w-full">{it.video ? <><video src={it.url} muted className="h-full w-full object-cover" /><Play size={16} fill="white" className="absolute inset-0 m-auto text-white" /></> : <img src={it.url} alt="" className="h-full w-full object-cover" />}</button>
                  <button onClick={() => removeAt(i)} aria-label={`Remove file ${i + 1}`} className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white"><X size={12} /></button>
                </div>
              ))}
              {items.length < 10 && <label className="grid h-16 w-16 shrink-0 cursor-pointer place-items-center rounded-lg border border-dashed border-black/20 dark:border-white/20" aria-label="Add more files"><ImagePlus size={20} /><input type="file" multiple accept={ACCEPT} onChange={(e) => { add([...e.target.files]); e.target.value = '' }} className="sr-only" /></label>}
            </div>
          </div>
        )}
      </div>

      {cur && (
        <div className="mt-6 space-y-4">
          <div className="flex items-start gap-3"><Avatar user={user} size={38} />
            <textarea value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} rows={4} placeholder="Write a caption. Add #hashtags and @mentions." aria-label="Caption" className="input" /></div>
          <p className="-mt-2 text-right text-xs text-ink-soft">{caption.length}/2200</p>
          <label className="block text-sm font-medium">Location<input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={100} className="input mt-1.5" placeholder="Add a location" /></label>
          <div>
            <label className="block text-sm font-medium">Tag people<input value={tagQ} onChange={(e) => setTagQ(e.target.value)} className="input mt-1.5" placeholder="Search by name or username" /></label>
            {tagRes.length > 0 && <ul className="mt-1 overflow-hidden rounded-xl border border-black/10 dark:border-night-line">{tagRes.map((r) => <li key={r.id}><button onClick={() => { setTags([...tags, r]); setTagQ(''); setTagRes([]) }} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10"><Avatar user={r} size={28} />{r.username}<span className="text-ink-soft">{r.full_name}</span></button></li>)}</ul>}
            {tags.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{tags.map((t) => <span key={t.id} className="flex items-center gap-1.5 rounded-full bg-glint/10 py-1 pl-3 pr-1.5 text-sm text-glint">@{t.username}<button onClick={() => setTags(tags.filter((x) => x.id !== t.id))} aria-label={`Remove ${t.username}`}><X size={14} /></button></span>)}</div>}
          </div>
          <label className="block text-sm font-medium">Who can see this
            <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className="input mt-1.5"><option value="public">Everyone</option><option value="followers">Followers only</option></select></label>
          {busy && <div className="h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" role="progressbar" aria-valuenow={progress} aria-label="Upload progress"><div className="h-full bg-glint transition-all" style={{ width: `${progress}%` }} /></div>}
          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={() => submit('draft')} disabled={busy} className="btn border border-black/10 dark:border-white/15">Save draft</button>
            <button onClick={() => submit(visibility)} disabled={busy} className="btn-primary">{busy ? `Uploading ${progress}%` : 'Share post'}</button>
          </div>
        </div>
      )}
      {error && <p className="mt-4 text-sm text-red-500" role="alert">{error}</p>}
      {editing && cur && <ImageEditor file={cur.file} url={cur.url} onApply={applyEdit} onClose={() => setEditing(false)} />}
      <Drafts key={draftsKey} />
    </div>
  )
}
