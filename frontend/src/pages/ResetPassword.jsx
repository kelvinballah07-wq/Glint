import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthLayout from '../layouts/AuthLayout'
import Field from '../components/Field'
import api, { errorOf } from '../services/api'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const token = params.get('token') || ''
  const [form, setForm] = useState({ password: '', confirm_password: '' })
  const [fields, setFields] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault(); setError(''); setFields({}); setBusy(true)
    try {
      await api.post('/auth/reset-password', { token, ...form })
      nav('/login', { state: { reset: true } })
    } catch (err) { const r = errorOf(err); setError(r.message); setFields(r.fields) }
    finally { setBusy(false) }
  }

  if (!token) return (
    <AuthLayout title="Link not valid" subtitle="This reset link is missing its token."
      footer={<Link to="/forgot-password" className="font-semibold text-glint">Request a new link</Link>} />
  )
  return (
    <AuthLayout title="Choose a new password" subtitle="Pick something you haven't used before.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="New password" type="password" value={form.password} onChange={set('password')} error={fields.password} autoComplete="new-password" hint="At least 8 characters with upper case, lower case and a number." />
        <Field label="Confirm new password" type="password" value={form.confirm_password} onChange={set('confirm_password')} error={fields.confirm_password} autoComplete="new-password" />
        {error && !Object.keys(fields).length && <p className="text-sm text-red-500" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button>
      </form>
    </AuthLayout>
  )
}
