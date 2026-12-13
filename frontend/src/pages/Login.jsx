import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../layouts/AuthLayout'
import Field from '../components/Field'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { errorOf } from '../services/api'

export default function Login() {
  const { login } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const loc = useLocation()
  const [form, setForm] = useState({ identifier: '', password: '', remember: false })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      await login(form.identifier, form.password, form.remember)
      nav(loc.state?.from?.pathname || '/', { replace: true })
    } catch (err) {
      setError(errorOf(err).message)
    } finally { setBusy(false) }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to see what's new."
      footer={<>New to Glint? <Link to="/register" className="font-semibold text-glint">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {loc.state?.registered && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-600 dark:text-emerald-400" role="status">Account created. Log in to get started.</p>}
        {loc.state?.reset && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-600 dark:text-emerald-400" role="status">Password updated. Log in with your new password.</p>}
        <Field label="Email or username" value={form.identifier} onChange={set('identifier')} autoComplete="username" required />
        <Field label="Password" type="password" value={form.password} onChange={set('password')} autoComplete="current-password" required />
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.remember} onChange={set('remember')} className="accent-glint" /> Remember me</label>
          <Link to="/forgot-password" className="font-medium text-glint">Forgot password?</Link>
        </div>
        {error && <p className="text-sm text-red-500" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
    </AuthLayout>
  )
}
