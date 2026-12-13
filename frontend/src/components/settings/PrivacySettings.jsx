import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from '../Avatar'
import Toggle from './Toggle'
import { card } from './AccountSettings'
import api, { errorOf } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

const Person = ({ u, children }) => (
  <li className="flex items-center gap-3 py-2">
    <Link to={`/u/${u.username}`}><Avatar user={u} size={40} /></Link>
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{u.username}</span><span className="block truncate text-xs text-ink-soft dark:text-white/60">{u.full_name}</span></span>
    {children}
  </li>
)
const ghost = 'btn border border-black/10 !px-3 !py-1.5 dark:border-white/15'

function Requests() {
  const toast = useToast()
  const [list, setList] = useState(null)
  useEffect(() => { api.get('/follow-requests').then((r) => setList(r.data.requests)).catch(() => setList([])) }, [])
  const act = async (r, what) => {
    try { await api.post(`/follow-requests/${r.request_id}/${what}`); setList((l) => l.filter((x) => x.request_id !== r.request_id)); toast(what === 'approve' ? 'Request approved' : 'Request declined') }
    catch (e) { toast(errorOf(e).message, 'error') }
  }
  return (
    <section className={card}><h2 className="font-semibold">Follow requests</h2>
      {list === null ? <p className="mt-2 text-sm text-ink-soft">Loading…</p> : list.length === 0 ? <p className="mt-2 text-sm text-ink-soft dark:text-white/60">No pending requests.</p> : (
        <ul className="mt-2">{list.map((r) => <Person key={r.request_id} u={r}><button onClick={() => act(r, 'approve')} className="btn-primary !px-3 !py-1.5">Approve</button><button onClick={() => act(r, 'reject')} className={ghost}>Decline</button></Person>)}</ul>)}
    </section>
  )
}

function Blocked() {
  const toast = useToast()
  const [list, setList] = useState(null)
  useEffect(() => { api.get('/blocks').then((r) => setList(r.data.users)).catch(() => setList([])) }, [])
  const unblock = async (u) => { try { await api.delete(`/users/${u.id}/block`); setList((l) => l.filter((x) => x.id !== u.id)); toast(`Unblocked @${u.username}`) } catch (e) { toast(errorOf(e).message, 'error') } }
  return (
    <section className={card}><h2 className="font-semibold">Blocked accounts</h2>
      {list === null ? <p className="mt-2 text-sm text-ink-soft">Loading…</p> : list.length === 0 ? <p className="mt-2 text-sm text-ink-soft dark:text-white/60">You haven't blocked anyone. Block someone from their profile menu.</p> : (
        <ul className="mt-2">{list.map((u) => <Person key={u.id} u={u}><button onClick={() => unblock(u)} className={ghost}>Unblock</button></Person>)}</ul>)}
    </section>
  )
}

function StoryVisibility() {
  const toast = useToast()
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [res, setRes] = useState([])
  useEffect(() => { api.get('/settings/story-hidden').then((r) => setList(r.data.users)).catch(() => setList([])) }, [])
  useEffect(() => {
    const t = q.trim()
    if (!t) { setRes([]); return }
    const id = setTimeout(() => api.get('/search', { params: { q: t, type: 'users', limit: 5 } }).then((r) => setRes(r.data.users)).catch(() => {}), 250)
    return () => clearTimeout(id)
  }, [q])
  const hide = async (u) => { try { const { data } = await api.post('/settings/story-hidden', { user_id: u.id }); setList(data.users); setQ(''); toast(`Your story is hidden from @${u.username}`) } catch (e) { toast(errorOf(e).message, 'error') } }
  const show = async (u) => { try { const { data } = await api.delete(`/settings/story-hidden/${u.id}`); setList(data.users) } catch (e) { toast(errorOf(e).message, 'error') } }
  return (
    <section className={card}><h2 className="font-semibold">Story visibility</h2>
      <p className="mt-1 text-sm text-ink-soft dark:text-white/60">Only your followers can see your stories. Hide them from specific people too.</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people to hide your story from" aria-label="Search people to hide your story from" className="input mt-3" />
      {res.length > 0 && <ul className="mt-1 rounded-xl border border-black/10 px-2 dark:border-night-line">{res.filter((u) => !list?.some((h) => h.id === u.id)).map((u) => <Person key={u.id} u={u}><button onClick={() => hide(u)} className={ghost}>Hide</button></Person>)}</ul>}
      {list?.length > 0 && <><h3 className="mb-1 mt-4 text-sm font-semibold text-ink-soft dark:text-white/60">Hidden from</h3><ul>{list.map((u) => <Person key={u.id} u={u}><button onClick={() => show(u)} className={ghost}>Show again</button></Person>)}</ul></>}
    </section>
  )
}

export default function PrivacySettings() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const setPrivate = async (v) => {
    setBusy(true)
    const body = new FormData(); body.append('is_private', String(v))
    try { const { data } = await api.put(`/users/${user.id}`, body); setUser((m) => ({ ...m, is_private: data.user.is_private })); toast(v ? 'Your account is now private' : 'Your account is now public. Pending requests were approved.') }
    catch (e) { toast(errorOf(e).message, 'error') } finally { setBusy(false) }
  }
  return (
    <div className="space-y-5">
      <section className={card}><h2 className="font-semibold">Account privacy</h2>
        <Toggle checked={!!user.is_private} onChange={setPrivate} disabled={busy} label="Private account" description="Only people you approve can see your posts and stories. Your current followers stay." /></section>
      <Requests /><StoryVisibility /><Blocked />
    </div>
  )
}
