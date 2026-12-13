import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Clock, Hash, Search as SearchIcon, X } from 'lucide-react'
import Avatar from '../components/Avatar'
import FollowButton from '../components/FollowButton'
import PostGrid from '../components/PostGrid'
import api from '../services/api'

export default function Search() {
  const [params, setParams] = useSearchParams()
  const urlQ = params.get('q') || ''
  const [text, setText] = useState(urlQ)
  const [q, setQ] = useState(urlQ)
  const [res, setRes] = useState(null)
  const [tab, setTab] = useState('users')
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => { setText(urlQ); setQ(urlQ) }, [urlQ])
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 250); return () => clearTimeout(t) }, [text])
  useEffect(() => { if (!q) api.get('/search/history').then((r) => setHistory(r.data.history)).catch(() => {}) }, [q])
  useEffect(() => {
    if (!q.replace('#', '')) { setRes(null); return }
    let alive = true; setLoading(true)
    api.get('/search', { params: { q } }).then((r) => { if (!alive) return; setRes(r.data); setTab(q.startsWith('#') ? 'posts' : r.data.users.length ? 'users' : r.data.hashtags.length ? 'tags' : 'posts') }).catch(() => alive && setRes({ users: [], hashtags: [], posts: [] })).finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [q])

  const remember = (term) => api.post('/search/history', { query: term }).catch(() => {})
  const submit = (e) => { e.preventDefault(); const t = text.trim(); if (t) { setParams({ q: t }); remember(t) } }
  const go = (term) => { setText(term); setParams({ q: term }); remember(term) }
  const tabs = res ? [{ k: 'users', label: 'Accounts', n: res.users.length }, { k: 'tags', label: 'Tags', n: res.hashtags.length }, { k: 'posts', label: 'Posts', n: res.posts.length }] : []
  const empty = <p className="py-14 text-center text-sm text-ink-soft dark:text-white/60">No results for “{q}”. Check the spelling or try something else.</p>

  return (
    <div>
      <form onSubmit={submit} role="search" className="relative">
        <SearchIcon size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft" />
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Search people, #tags and captions" aria-label="Search" className="input !rounded-full !py-3 pl-11 pr-10" />
        {text && <button type="button" onClick={() => { setText(''); setParams({}) }} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft"><X size={18} /></button>}
      </form>

      {!q.replace('#', '') ? (
        <section className="mt-6" aria-label="Recent searches">
          {history.length === 0 ? <p className="py-14 text-center text-sm text-ink-soft dark:text-white/60">Search for people, hashtags or words in captions.</p> : (<>
            <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Recent</h2><button onClick={() => api.delete('/search/history').then(() => setHistory([]))} className="text-sm font-semibold text-glint">Clear all</button></div>
            <ul>{history.map((h) => (
              <li key={h.id} className="flex items-center gap-3 rounded-lg px-1 py-2 hover:bg-black/5 dark:hover:bg-white/10">
                <button onClick={() => go(h.query)} className="flex flex-1 items-center gap-3 text-left text-sm"><Clock size={16} className="text-ink-soft" />{h.query}</button>
                <button onClick={() => api.delete(`/search/history/${h.id}`).then(() => setHistory((l) => l.filter((x) => x.id !== h.id)))} aria-label={`Remove ${h.query}`} className="text-ink-soft"><X size={16} /></button>
              </li>))}</ul></>)}
        </section>
      ) : loading && !res ? <p className="py-14 text-center text-sm text-ink-soft">Searching…</p> : res && (
        <div className="mt-5">
          <div role="tablist" className="flex gap-2 border-b border-black/10 dark:border-night-line">
            {tabs.map((t) => <button key={t.k} role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === t.k ? 'border-ink dark:border-white' : 'border-transparent text-ink-soft dark:text-white/50'}`}>{t.label}{t.n ? ` (${t.n})` : ''}</button>)}
          </div>
          <div className="mt-3">
            {tab === 'users' && (res.users.length ? <ul className="space-y-1">{res.users.map((u) => (
              <li key={u.id} className="flex items-center gap-3 rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/5">
                <Link to={`/u/${u.username}`} onClick={() => remember(q)} className="flex min-w-0 flex-1 items-center gap-3"><Avatar user={u} size={44} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{u.username}</span><span className="block truncate text-sm text-ink-soft dark:text-white/60">{u.full_name}</span></span></Link>
                <FollowButton user={u} />
              </li>))}</ul> : empty)}
            {tab === 'tags' && (res.hashtags.length ? <ul>{res.hashtags.map((h) => (
              <li key={h.name}><button onClick={() => go(`#${h.name}`)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-black/5 dark:hover:bg-white/5"><span className="grid h-11 w-11 place-items-center rounded-full border border-black/10 dark:border-white/15"><Hash size={18} /></span><span><span className="block text-sm font-semibold">#{h.name}</span><span className="text-sm text-ink-soft dark:text-white/60">{h.post_count} {h.post_count === 1 ? 'post' : 'posts'}</span></span></button></li>))}</ul> : empty)}
            {tab === 'posts' && (res.posts.length ? <PostGrid posts={res.posts} /> : empty)}
          </div>
        </div>
      )}
    </div>
  )
}
