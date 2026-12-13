import { Link } from 'react-router-dom'
import { Compass, PlusSquare } from 'lucide-react'
import StoryTray from '../components/StoryTray'
import PostCard from '../components/PostCard'
import PostSkeleton from '../components/PostSkeleton'
import useInfinite from '../hooks/useInfinite'
import api from '../services/api'

export default function Home() {
  const { items, setItems, loading, done, error, sentinel, reload } = useInfinite(async (cursor) => {
    const { data } = await api.get('/posts', { params: cursor ? { cursor } : {} })
    return { items: data.posts, next: data.next_cursor }
  })
  return (
    <div>
      <StoryTray />
      <div className="space-y-5">
        {items.map((p) => <PostCard key={p.id} post={p} onDeleted={(id) => setItems((l) => l.filter((x) => x.id !== id))} />)}
        {loading && [0, 1].map((i) => <PostSkeleton key={i} />)}
        {error && <p className="text-center text-sm text-red-500" role="alert">{error} <button onClick={reload} className="font-semibold underline">Try again</button></p>}
        {!loading && !error && items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-black/15 px-6 py-16 text-center dark:border-white/15">
            <h1 className="font-display text-2xl font-extrabold">Your feed is empty</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink-soft dark:text-white/60">Follow people to see their posts here, or share your first photo.</p>
            <div className="mt-5 flex justify-center gap-3"><Link to="/explore" className="btn-primary"><Compass size={16} /> Find people</Link><Link to="/create" className="btn border border-black/10 dark:border-white/15"><PlusSquare size={16} /> Create a post</Link></div>
          </div>
        )}
        {!done && <div ref={sentinel} className="h-4" />}
        {done && items.length > 0 && <p className="py-6 text-center text-sm text-ink-soft dark:text-white/50">You're all caught up.</p>}
      </div>
    </div>
  )
}
