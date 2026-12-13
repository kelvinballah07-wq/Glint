import { useState } from 'react'
import Field from '../Field'
import Modal from '../Modal'
import api, { errorOf, tokenStore } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export const card = 'rounded-2xl border border-black/10 p-5 dark:border-night-line'

function useForm(initial) {
  const [v, setV] = useState(initial)
  const [fields, setFields] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return { v, set: (k) => (e) => setV({ ...v, [k]: e.target.value }), setV, fields, setFields, error, setError, busy, setBusy }
}

function Personal() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const f = useForm({ full_name: user.full_name || '', username: user.username, bio: user.bio || '', website: user.website || '', location: user.location || '' })
  const submit = async (e) => {
    e.preventDefault(); f.setBusy(true); f.setError(''); f.setFields({})
    const body = new FormData(); Object.entries(f.v).forEach(([k, x]) => body.append(k, x))
    try { const { data } = await api.put(`/users/${user.id}`, body); setUser((m) => ({ ...m, ...data.user })); toast('Personal information saved') }
    catch (err) { const r = errorOf(err); f.setError(r.message); f.setFields(r.fields) } finally { f.setBusy(false) }
  }
  return (
    <form onSubmit={submit} className={`${card} space-y-4`} noValidate>
      <h2 className="font-semibold">Personal information</h2>
      <Field label="Name" value={f.v.full_name} onChange={f.set('full_name')} error={f.fields.full_name} />
      <Field label="Username" value={f.v.username} onChange={f.set('username')} error={f.fields.username} hint="Changing it changes your profile link." />
      <label className="block"><span className="mb-1.5 block text-sm font-medium">Bio</span><textarea value={f.v.bio} onChange={f.set('bio')} maxLength={150} rows={3} className="input" />{f.fields.bio && <span className="text-xs text-red-500">{f.fields.bio}</span>}</label>
      <Field label="Website" value={f.v.website} onChange={f.set('website')} error={f.fields.website} />
      <Field label="Location" value={f.v.location} onChange={f.set('location')} error={f.fields.location} />
      {f.error && !Object.keys(f.fields).length && <p className="text-sm text-red-500" role="alert">{f.error}</p>}
      <button className="btn-primary" disabled={f.busy}>{f.busy ? 'Saving…' : 'Save changes'}</button>
    </form>
  )
}

function Email() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const f = useForm({ email: '', password: '' })
  const submit = async (e) => {
    e.preventDefault(); f.setBusy(true); f.setError(''); f.setFields({})
    try { const { data } = await api.put('/account/email', f.v); setUser((m) => ({ ...m, email: data.email })); f.setV({ email: '', password: '' }); toast('Email updated') }
    catch (err) { const r = errorOf(err); f.setError(r.message); f.setFields(r.fields) } finally { f.setBusy(false) }
  }
  return (
    <form onSubmit={submit} className={`${card} space-y-4`} noValidate>
      <div><h2 className="font-semibold">Email</h2><p className="mt-1 text-sm text-ink-soft dark:text-white/60">Current: {user.email}</p></div>
      <Field label="New email" type="email" value={f.v.email} onChange={f.set('email')} error={f.fields.email} autoComplete="email" />
      <Field label="Current password" type="password" value={f.v.password} onChange={f.set('password')} error={f.fields.password} autoComplete="current-password" />
      {f.error && !Object.keys(f.fields).length && <p className="text-sm text-red-500" role="alert">{f.error}</p>}
      <button className="btn-primary" disabled={f.busy || !f.v.email || !f.v.password}>{f.busy ? 'Saving…' : 'Update email'}</button>
    </form>
  )
}

function Password() {
  const toast = useToast()
  const blank = { current_password: '', new_password: '', confirm_password: '' }
  const f = useForm(blank)
  const submit = async (e) => {
    e.preventDefault(); f.setBusy(true); f.setError(''); f.setFields({})
    try { await api.put('/account/password', f.v); f.setV(blank); toast('Password changed') }
    catch (err) { const r = errorOf(err); f.setError(r.message); f.setFields(r.fields) } finally { f.setBusy(false) }
  }
  return (
    <form onSubmit={submit} className={`${card} space-y-4`} noValidate>
      <h2 className="font-semibold">Password</h2>
      <Field label="Current password" type="password" value={f.v.current_password} onChange={f.set('current_password')} error={f.fields.current_password} autoComplete="current-password" />
      <Field label="New password" type="password" value={f.v.new_password} onChange={f.set('new_password')} error={f.fields.new_password} autoComplete="new-password" hint="At least 8 characters with upper case, lower case and a number." />
      <Field label="Confirm new password" type="password" value={f.v.confirm_password} onChange={f.set('confirm_password')} error={f.fields.confirm_password} autoComplete="new-password" />
      {f.error && !Object.keys(f.fields).length && <p className="text-sm text-red-500" role="alert">{f.error}</p>}
      <button className="btn-primary" disabled={f.busy || !f.v.current_password || !f.v.new_password}>{f.busy ? 'Saving…' : 'Change password'}</button>
    </form>
  )
}

function Danger() {
  const [mode, setMode] = useState(null) // 'deactivate' | 'delete'
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => { setMode(null); setPassword(''); setConfirm(''); setError('') }
  const go = async () => {
    setBusy(true); setError('')
    try { await api.post(`/account/${mode}`, { password }); tokenStore.clear(); window.location.assign('/login') }
    catch (e) { setError(errorOf(e).message); setBusy(false) }
  }
  return (
    <section className={`${card} border-red-500/30`}>
      <h2 className="font-semibold text-red-500">Deactivate or delete</h2>
      <div className="mt-3 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-4"><p className="text-ink-soft dark:text-white/60"><b className="text-ink dark:text-white">Deactivate.</b> Hides your profile and posts. Log in again to bring everything back.</p><button onClick={() => setMode('deactivate')} className="btn shrink-0 border border-black/10 dark:border-white/15">Deactivate</button></div>
        <div className="flex items-center justify-between gap-4"><p className="text-ink-soft dark:text-white/60"><b className="text-ink dark:text-white">Delete.</b> Permanently removes your account, posts, stories and messages.</p><button onClick={() => setMode('delete')} className="btn shrink-0 bg-red-500 text-white hover:bg-red-600">Delete</button></div>
      </div>
      {mode && (
        <Modal title={mode === 'delete' ? 'Delete your account?' : 'Deactivate your account?'} onClose={close}>
          <p className="text-sm text-ink-soft dark:text-white/60">{mode === 'delete' ? 'This can’t be undone. Everything you shared is erased for good.' : 'You’ll be logged out. Log in with your password any time to reactivate.'}</p>
          <div className="mt-4 space-y-3">
            <Field label="Your password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            {mode === 'delete' && <Field label="Type DELETE to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
            {error && <p className="text-sm text-red-500" role="alert">{error}</p>}
          </div>
          <div className="mt-5 flex justify-end gap-2"><button onClick={close} className="btn border border-black/10 dark:border-white/15">Cancel</button>
            <button onClick={go} disabled={busy || !password || (mode === 'delete' && confirm !== 'DELETE')} className="btn bg-red-500 text-white hover:bg-red-600">{busy ? 'Working…' : mode === 'delete' ? 'Delete forever' : 'Deactivate'}</button></div>
        </Modal>
      )}
    </section>
  )
}

export default function AccountSettings() { return <div className="space-y-5"><Personal /><Email /><Password /><Danger /></div> }
