import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from './Avatar'
import FollowButton from './FollowButton'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'

const Skeleton = () => (
  <div className="flex animate-pulse items-center gap-3 py-2">
    <div className="h-10 w-10 rounded-full bg-black/10 dark:bg-white/10" />
    <div className="flex-1 space-y-2"><div className="h-3 w-24 rounded bg-black/10 dark:bg-white/10" /><div className="h-3 w-16 rounded bg-black/10 dark:bg-white/10" /></div>
  </div>
)

export default function RightPanel() {
  const { user, logout } = useAuth()
  const [people, setPeople] = useState(null)
  const [tags, setTags] = useState(null)

  useEffect(() => {
    api.get('/users/suggestions').then((r) => setPeople(r.data.users)).catch(() => setPeople([]))
    api.get('/hashtags/trending').then((r) => setTags(r.data.hashtags)).catch(() => setTags([]))
  }, [])

  const heading = 'mb-2 text-sm font-semibold text-ink-soft dark:text-white/60'
  return (
    <aside className="sticky top-0 hidden h-screen w-80 shrink-0 overflow-y-auto py-8 xl:block" aria-label="Suggestions">
      <div className="flex items-center gap-3">
        <Link to={`/u/${user.username}`}><Avatar user={user} size={56} /></Link>
        <div className="min-w-0 flex-1">
          <Link to={`/u/${user.username}`} className="block truncate text-sm font-semibold">{user.username}</Link>
          <p className="truncate text-sm text-ink-soft dark:text-white/60">{user.full_name}</p>
        </div>
        <button onClick={logout} className="text-xs font-semibold text-glint hover:text-glint-deep">Log out</button>
      </div>

      <h2 className={`${heading} mt-7`}>Suggested for you</h2>
      {people === null ? <><Skeleton /><Skeleton /><Skeleton /></> : people.length === 0 ? (
        <p className="py-2 text-sm text-ink-soft dark:text-white/50">No suggestions yet. They appear as more people join.</p>
      ) : people.map((p) => (
        <div key={p.id} className="flex items-center gap-3 py-2">
          <Link to={`/u/${p.username}`}><Avatar user={p} size={40} /></Link>
          <div className="min-w-0 flex-1">
            <Link to={`/u/${p.username}`} className="block truncate text-sm font-semibold">{p.username}</Link>
            <p className="truncate text-xs text-ink-soft dark:text-white/50">{p.full_name}</p>
          </div>
          <FollowButton user={p} className="!bg-transparent !px-0 !py-0 !text-xs !text-glint hover:!bg-transparent" />
        </div>
      ))}

      <h2 className={`${heading} mt-7`}>Trending this week</h2>
      {tags === null ? <Skeleton /> : tags.length === 0 ? (
        <p className="py-2 text-sm text-ink-soft dark:text-white/50">No trending hashtags yet. Use #tags in your posts to start one.</p>
      ) : tags.map((t) => (
        <Link key={t.name} to={`/search?q=%23${encodeURIComponent(t.name)}`} className="block py-1.5 text-sm hover:text-glint">
          <span className="font-semibold">#{t.name}</span>
          <span className="ml-2 text-xs text-ink-soft dark:text-white/50">{t.post_count} {t.post_count === 1 ? 'post' : 'posts'}</span>
        </Link>
      ))}

      <p className="mt-10 text-xs text-ink-soft dark:text-white/40">© {new Date().getFullYear()} Glint · <Link to="/settings" className="hover:underline">Settings</Link></p>
    </aside>
  )
}
