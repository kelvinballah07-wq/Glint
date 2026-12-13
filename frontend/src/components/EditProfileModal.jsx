import { useState } from 'react'
import Modal from './Modal'
import Field from './Field'
import Avatar from './Avatar'
import api, { errorOf } from '../services/api'

export default function EditProfileModal({ user, onClose, onSaved }) {
  const [f, setF] = useState({ full_name: user.full_name || '', username: user.username, bio: user.bio || '', website: user.website || '', location: user.location || '', is_private: !!user.is_private })
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [remove, setRemove] = useState(false)
  const [fields, setFields] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const pick = (e) => {
    const x = e.target.files[0]; if (!x) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(x.type)) return setFields({ profile_picture: 'Use a JPEG, PNG or WEBP image.' })
    if (x.size > 5 * 1024 * 1024) return setFields({ profile_picture: 'Image must be under 5 MB.' })
    setFields({}); setFile(x); setRemove(false); setPreview(URL.createObjectURL(x))
  }
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setFields({})
    const body = new FormData()
    Object.entries(f).forEach(([k, v]) => body.append(k, typeof v === 'boolean' ? String(v) : v))
    if (file) body.append('profile_picture', file)
    if (remove) body.append('remove_picture', 'true')
    try { const { data } = await api.put(`/users/${user.id}`, body); onSaved(data.user) }
    catch (err) { const r = errorOf(err); setError(r.message); setFields(r.fields) } finally { setBusy(false) }
  }
  const shown = remove ? { ...user, profile_picture: null } : preview ? { ...user, profile_picture: preview } : user
  return (
    <Modal title="Edit profile" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="flex items-center gap-4">
          <Avatar user={shown} size={64} />
          <div className="text-sm">
            <label className="cursor-pointer font-semibold text-glint">Change photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="sr-only" /></label>
            {(user.profile_picture || preview) && !remove && <button type="button" onClick={() => { setRemove(true); setFile(null); setPreview('') }} className="ml-4 text-ink-soft hover:text-red-500">Remove</button>}
            {fields.profile_picture && <p className="text-xs text-red-500">{fields.profile_picture}</p>}
          </div>
        </div>
        <Field label="Name" value={f.full_name} onChange={set('full_name')} error={fields.full_name} />
        <Field label="Username" value={f.username} onChange={set('username')} error={fields.username} />
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Bio</span>
          <textarea value={f.bio} onChange={set('bio')} maxLength={150} rows={3} className="input" /><span className="mt-1 block text-right text-xs text-ink-soft">{f.bio.length}/150</span>
          {fields.bio && <span className="text-xs text-red-500">{fields.bio}</span>}</label>
        <Field label="Website" value={f.website} onChange={set('website')} error={fields.website} placeholder="example.com" />
        <Field label="Location" value={f.location} onChange={set('location')} error={fields.location} />
        <label className="flex items-start gap-3 rounded-xl border border-black/10 p-3 text-sm dark:border-night-line">
          <input type="checkbox" checked={f.is_private} onChange={(e) => setF({ ...f, is_private: e.target.checked })} className="mt-0.5 accent-glint" />
          <span><span className="font-medium">Private account</span><span className="block text-ink-soft dark:text-white/60">Only people you approve can see your posts and stories.</span></span>
        </label>
        {error && !Object.keys(fields).length && <p className="text-sm text-red-500" role="alert">{error}</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="btn border border-black/10 dark:border-white/15">Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
      </form>
    </Modal>
  )
}
