import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import PostGrid from '../components/PostGrid'
import Avatar from '../components/Avatar'
import FollowButton from '../components/FollowButton'
import useInfinite from '../hooks/useInfinite'
import api from '../services/api'

export default function Explore() {
  const [people, setPeople] = useState(null)
  const [tags, setTags] = useState(null)
  useEffect(() => { api.get('/users/suggestions').then((r) => setPeople(r.data.users)).catch(() => setPeople([])); api.get('/hashtags/trending').then((r) => setTags(r.data.hashtags)).catch(() => setTags([])) }, [])
  const { items, loading, done, sentinel, error } = useInfinite(async (page) => {
    const { data } = await api.get('/explore', { params: { page: page || 0 } })
    return { items: data.posts, next: data.next_page }
  })
  return (
    <div className="space-y-7">
      <Link to="/search" className="flex items-center gap-3 rounded-xl bg-black/[.04] px-4 py-3 text-sm text-ink-soft dark:bg-white/10 dark:text-white/50"><Search size={18} />Search people, tags and posts</Link>
      {tags?.length > 0 && <section aria-label="Trending hashtags"><h2 className="mb-2 font-semibold">Trending this week</h2><div className="flex flex-wrap gap-2">{tags.map((t) => <Link key={t.name} to={`/search?q=%23${encodeURIComponent(t.name)}`} className="rounded-full border border-black/10 px-3.5 py-1.5 text-sm hover:border-glint hover:text-glint dark:border-white/15">#{t.name} <span className="text-ink-soft dark:text-white/50">{t.post_count}</span></Link>)}</div></section>}
      {people?.length > 0 && <section aria-label="Suggested accounts"><h2 className="mb-2 font-semibold">People to follow</h2>
        <div className="flex gap-3 overflow-x-auto pb-2">{people.map((p) => (
          <div key={p.id} className="flex w-36 shrink-0 flex-col items-center gap-2 rounded-2xl border border-black/10 p-4 text-center dark:border-night-line">
            <Link to={`/u/${p.username}`} className="flex flex-col items-center gap-2"><Avatar user={p} size={56} /><span className="w-full truncate text-sm font-semibold">{p.username}</span></Link>
            <FollowButton user={p} />
          </div>))}</div></section>}
      <section aria-label="Popular posts">
        <h2 className="mb-2 font-semibold">Popular right now</h2>
        {items.length > 0 && <PostGrid posts={items} />}
        {loading && <div className="grid grid-cols-3 gap-1">{[...Array(9)].map((_, i) => <div key={i} className="aspect-square animate-pulse bg-black/10 dark:bg-white/10" />)}</div>}
        {!loading && !error && items.length === 0 && <p className="py-14 text-center text-sm text-ink-soft dark:text-white/60">Nothing to explore yet. Posts from public accounts show up here.</p>}
        {error && <p className="py-6 text-center text-sm text-red-500">{error}</p>}
        {!done && <div ref={sentinel} className="h-4" />}
      </section>
    </div>
  )
}
