import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Bookmark, Clapperboard, Grid3x3, Link2, Lock, MapPin, MoreHorizontal, Tag, BadgeCheck, ShieldOff } from 'lucide-react'
import Avatar from '../components/Avatar'
import FollowButton from '../components/FollowButton'
import PostGrid from '../components/PostGrid'
import UserListModal from '../components/UserListModal'
import EditProfileModal from '../components/EditProfileModal'
import RequestsModal from '../components/RequestsModal'
import useInfinite from '../hooks/useInfinite'
import api, { errorOf } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const TABS = [{ k: 'posts', label: 'Posts', icon: Grid3x3 }, { k: 'reels', label: 'Reels', icon: Clapperboard }, { k: 'saved', label: 'Saved', icon: Bookmark, own: true }, { k: 'tagged', label: 'Tagged', icon: Tag }]
const EMPTY = { posts: 'No posts yet.', reels: 'No reels yet. Videos you share appear here.', saved: 'Nothing saved yet. Tap the bookmark on any post.', tagged: 'No tagged posts yet.' }

function Grid({ profile, tab }) {
  const { items, loading, done, sentinel, error } = useInfinite(async (cursor) => {
    const url = tab === 'saved' ? '/posts/saved' : `/users/${profile.id}/posts`
    const { data } = await api.get(url, { params: { ...(tab !== 'saved' ? { tab } : {}), ...(cursor ? { cursor } : {}) } })
    return { items: data.posts, next: data.next_cursor }
  }, [profile.id, tab])
  return (
    <div>
      {items.length > 0 && <PostGrid posts={items} />}
      {loading && <div className="grid grid-cols-3 gap-1">{[...Array(6)].map((_, i) => <div key={i} className="aspect-square animate-pulse bg-black/10 dark:bg-white/10" />)}</div>}
      {!loading && items.length === 0 && !error && <p className="py-16 text-center text-sm text-ink-soft dark:text-white/60">{EMPTY[tab]}</p>}
      {error && <p className="py-8 text-center text-sm text-red-500">{error}</p>}
      {!done && <div ref={sentinel} className="h-4" />}
    </div>
  )
}

export default function Profile() {
  const { username } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { user: me, setUser } = useAuth()
  const [data, setData] = useState(undefined)
  const [tab, setTab] = useState('posts')
  const [modal, setModal] = useState(null) // followers | following | edit | requests | block
  const [menu, setMenu] = useState(false)
  const [pending, setPending] = useState(0)
  const menuRef = useRef(null)

  const load = () => api.get(`/users/${username}`).then((r) => setData(r.data)).catch(() => setData(null))
  useEffect(() => { setData(undefined); setTab('posts'); load() }, [username]) // eslint-disable-line
  useEffect(() => { if (data?.relationship.is_me) api.get('/follow-requests').then((r) => setPending(r.data.requests.length)).catch(() => {}) }, [data?.user.id]) // eslint-disable-line
  useEffect(() => {
    if (!menu) return
    const close = (e) => !menuRef.current?.contains(e.target) && setMenu(false)
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close)
  }, [menu])

  if (data === undefined) return <div className="animate-pulse space-y-6"><div className="flex gap-6"><div className="h-24 w-24 rounded-full bg-black/10 dark:bg-white/10" /><div className="flex-1 space-y-3"><div className="h-5 w-40 rounded bg-black/10 dark:bg-white/10" /><div className="h-4 w-64 rounded bg-black/10 dark:bg-white/10" /></div></div></div>
  if (data === null) return (
    <div className="rounded-2xl border border-dashed border-black/15 px-6 py-16 text-center dark:border-white/15">
      <h1 className="font-display text-2xl font-extrabold">This account doesn't exist</h1>
      <p className="mt-2 text-sm text-ink-soft dark:text-white/60">Check the username and try again.</p>
      <Link to="/" className="btn-primary mt-5">Back to home</Link>
    </div>
  )

  const { user: u, relationship: rel, can_view } = data
  const isMe = rel.is_me
  const patch = (d) => setData((x) => ({ ...x, ...d }))
  const onFollow = (s) => setData((x) => ({ ...x, user: { ...x.user, followers: s.followers_count }, relationship: { ...x.relationship, following: s.following, requested: s.requested }, can_view: !x.user.is_private || s.following }))
  const toggleBlock = async () => {
    try { await api[rel.blocked ? 'delete' : 'post'](`/users/${u.id}/block`); toast(rel.blocked ? `Unblocked @${u.username}` : `Blocked @${u.username}`); setModal(null); load() }
    catch (e) { toast(errorOf(e).message, 'error') }
  }
  const saved = (nu) => {
    setUser((m) => ({ ...m, ...nu })); setModal(null); toast('Profile updated')
    if (nu.username !== username) nav(`/u/${nu.username}`, { replace: true }); else load()
  }
  const startChat = async () => {
    try { const { data: r } = await api.post('/conversations', { user_id: u.id }); nav(`/messages/${r.conversation.id}`) }
    catch (e) { toast(errorOf(e).message, 'error') }
  }
  const stat = 'text-center sm:text-left'
  const tabs = TABS.filter((t) => !t.own || isMe)

  return (
    <div>
      <header className="flex flex-col gap-5 sm:flex-row sm:gap-10">
        <div className="mx-auto sm:mx-0"><Avatar user={u} size={120} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <h1 className="flex items-center gap-1.5 font-display text-2xl font-extrabold">{u.username}{!!u.is_verified && <BadgeCheck size={20} className="text-glint" aria-label="Verified" />}</h1>
            {isMe ? (<>
              <button onClick={() => setModal('edit')} className="btn border border-black/10 !py-1.5 dark:border-white/15">Edit profile</button>
              {pending > 0 && <button onClick={() => setModal('requests')} className="btn-primary !py-1.5">Requests ({pending})</button>}
            </>) : !rel.blocked && (<>
              <FollowButton user={{ id: u.id, following: rel.following, requested: rel.requested }} onChange={onFollow} />
              <button onClick={startChat} className="btn border border-black/10 !py-1.5 dark:border-white/15">Message</button>
            </>)}
            {!isMe && (
              <div ref={menuRef} className="relative">
                <button onClick={() => setMenu((m) => !m)} aria-label="More options" aria-expanded={menu} className="rounded-full p-1.5 hover:bg-black/5 dark:hover:bg-white/10"><MoreHorizontal size={22} /></button>
                {menu && <div role="menu" className="absolute left-0 z-20 mt-1 w-44 rounded-xl border border-black/10 bg-white p-1.5 shadow-xl dark:border-night-line dark:bg-night-raised sm:right-0 sm:left-auto">
                  <button role="menuitem" onClick={() => { setMenu(false); rel.blocked ? toggleBlock() : setModal('block') }} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-500 hover:bg-black/5 dark:hover:bg-white/10">{rel.blocked ? 'Unblock' : 'Block'}</button>
                </div>}
              </div>
            )}
          </div>
          <ul className="mt-4 flex justify-center gap-8 text-sm sm:justify-start">
            <li className={stat}><b>{u.posts}</b> {u.posts === 1 ? 'post' : 'posts'}</li>
            <li className={stat}><button disabled={!can_view} onClick={() => setModal('followers')} className="disabled:cursor-default"><b>{u.followers}</b> {u.followers === 1 ? 'follower' : 'followers'}</button></li>
            <li className={stat}><button disabled={!can_view} onClick={() => setModal('following')} className="disabled:cursor-default"><b>{u.following}</b> following</button></li>
          </ul>
          <div className="mt-4 space-y-1 text-center text-sm sm:text-left">
            <p className="font-semibold">{u.full_name}</p>
            {u.bio && <p className="whitespace-pre-wrap">{u.bio}</p>}
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-ink-soft sm:justify-start dark:text-white/60">
              {u.location && <span className="flex items-center gap-1"><MapPin size={14} />{u.location}</span>}
              {u.website && <a href={u.website} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1 font-medium text-glint"><Link2 size={14} />{u.website.replace(/^https?:\/\//, '')}</a>}
            </div>
          </div>
        </div>
      </header>

      {rel.blocked ? (
        <div className="mt-10 rounded-2xl border border-dashed border-black/15 py-14 text-center dark:border-white/15"><ShieldOff className="mx-auto mb-3" /><p className="font-semibold">You blocked @{u.username}</p><p className="mt-1 text-sm text-ink-soft dark:text-white/60">They can't see your posts or find your profile.</p><button onClick={toggleBlock} className="btn-primary mt-4">Unblock</button></div>
      ) : !can_view ? (
        <div className="mt-10 rounded-2xl border border-dashed border-black/15 py-14 text-center dark:border-white/15"><Lock className="mx-auto mb-3" /><p className="font-semibold">This account is private</p><p className="mt-1 text-sm text-ink-soft dark:text-white/60">{rel.requested ? 'Your request is waiting for approval.' : 'Follow this account to see their posts and stories.'}</p></div>
      ) : (<>
        <nav className="mt-8 flex justify-center border-t border-black/10 dark:border-night-line" aria-label="Profile sections" role="tablist">
          {tabs.map(({ k, label, icon: Icon }) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mt-px flex items-center gap-2 border-t-2 px-5 py-3 text-sm font-semibold ${tab === k ? 'border-ink text-ink dark:border-white dark:text-white' : 'border-transparent text-ink-soft dark:text-white/50'}`}><Icon size={16} />{label}</button>
          ))}
        </nav>
        <Grid profile={u} tab={tab} />
      </>)}

      {modal === 'followers' && <UserListModal title="Followers" empty="No followers yet." load={() => api.get(`/users/${u.id}/followers`).then((r) => r.data.users)} onClose={() => setModal(null)} />}
      {modal === 'following' && <UserListModal title="Following" empty="Not following anyone yet." load={() => api.get(`/users/${u.id}/following`).then((r) => r.data.users)} onClose={() => setModal(null)} />}
      {modal === 'edit' && <EditProfileModal user={u} onClose={() => setModal(null)} onSaved={saved} />}
      {modal === 'requests' && <RequestsModal onClose={() => setModal(null)} onChanged={(gained, removed) => { setPending((n) => n - removed); patch({ user: { ...u, followers: u.followers + gained } }) }} />}
      {modal === 'block' && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && setModal(null)}>
          <div role="dialog" aria-modal="true" aria-label="Block account" className="w-full max-w-sm rounded-2xl bg-white p-6 dark:bg-night-raised">
            <h2 className="font-display text-lg font-extrabold">Block @{u.username}?</h2>
            <p className="mt-2 text-sm text-ink-soft dark:text-white/60">They won't be able to find your profile, posts or stories. They aren't told you blocked them, and any follows between you are removed.</p>
            <div className="mt-5 flex justify-end gap-2"><button onClick={() => setModal(null)} className="btn border border-black/10 dark:border-white/15">Cancel</button><button onClick={toggleBlock} className="btn bg-red-500 text-white hover:bg-red-600">Block</button></div>
          </div>
        </div>
      )}
    </div>
  )
}
