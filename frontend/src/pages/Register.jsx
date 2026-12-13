import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Camera } from 'lucide-react'
import AuthLayout from '../layouts/AuthLayout'
import Field from '../components/Field'
import api, { errorOf } from '../services/api'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']

export default function Register() {
  const nav = useNavigate()
  const [form, setForm] = useState({ full_name: '', username: '', email: '', password: '', confirm_password: '' })
  const [avatar, setAvatar] = useState(null)
  const [preview, setPreview] = useState('')
  const [fields, setFields] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const pick = (e) => {
    const f = e.target.files[0]
    if (!f) return
    if (!TYPES.includes(f.type)) return setFields({ ...fields, profile_picture: 'Use a JPEG, PNG or WEBP image.' })
    if (f.size > 5 * 1024 * 1024) return setFields({ ...fields, profile_picture: 'Image must be under 5 MB.' })
    setFields({ ...fields, profile_picture: '' }); setAvatar(f); setPreview(URL.createObjectURL(f))
  }

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setFields({}); setBusy(true)
    const body = new FormData()
    Object.entries(form).forEach(([k, v]) => body.append(k, v))
    if (avatar) body.append('profile_picture', avatar)
    try {
      await api.post('/auth/register', body)
      nav('/login', { state: { registered: true } })
    } catch (err) {
      const r = errorOf(err); setError(r.message); setFields(r.fields)
    } finally { setBusy(false) }
  }

  return (
    <AuthLayout title="Create your account" subtitle="It takes less than a minute."
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-glint">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="flex items-center gap-4">
          <label className="relative grid h-16 w-16 cursor-pointer place-items-center overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
            {preview ? <img src={preview} alt="Profile preview" className="h-full w-full object-cover" /> : <Camera size={22} className="text-ink-soft" />}
            <input type="file" accept={TYPES.join(',')} onChange={pick} className="sr-only" />
          </label>
          <div className="text-sm"><p className="font-medium">Profile picture</p><p className="text-ink-soft dark:text-white/50">Optional · JPEG, PNG or WEBP</p>
            {fields.profile_picture && <p className="text-xs text-red-500">{fields.profile_picture}</p>}</div>
        </div>
        <Field label="Full name" value={form.full_name} onChange={set('full_name')} error={fields.full_name} autoComplete="name" />
        <Field label="Username" value={form.username} onChange={set('username')} error={fields.username} autoComplete="username" hint="Lowercase letters, numbers, dots and underscores." />
        <Field label="Email" type="email" value={form.email} onChange={set('email')} error={fields.email} autoComplete="email" />
        <Field label="Password" type="password" value={form.password} onChange={set('password')} error={fields.password} autoComplete="new-password" hint="At least 8 characters with upper case, lower case and a number." />
        <Field label="Confirm password" type="password" value={form.confirm_password} onChange={set('confirm_password')} error={fields.confirm_password} autoComplete="new-password" />
        {error && !Object.keys(fields).length && <p className="text-sm text-red-500" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthLayout>
  )
}
