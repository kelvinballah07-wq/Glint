import { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthLayout from '../layouts/AuthLayout'
import Field from '../components/Field'
import api, { errorOf } from '../services/api'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true)
    try { await api.post('/auth/forgot-password', { email }); setSent(true) }
    catch (err) { setError(errorOf(err).message) }
    finally { setBusy(false) }
  }

  return (
    <AuthLayout title="Reset your password" subtitle="Enter your email and we'll send you a reset link."
      footer={<Link to="/login" className="font-semibold text-glint">Back to log in</Link>}>
      {sent ? (
        <p className="rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400" role="status">
          If an account exists for {email}, a reset link is on its way. It expires in 1 hour.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          {error && <p className="text-sm text-red-500" role="alert">{error}</p>}
          <button className="btn-primary w-full" disabled={busy || !email}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
      )}
    </AuthLayout>
  )
}
