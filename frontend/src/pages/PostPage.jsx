import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import PostCard from '../components/PostCard'
import CommentsPanel from '../components/CommentsPanel'
import PostSkeleton from '../components/PostSkeleton'
import api from '../services/api'

export default function PostPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const [post, setPost] = useState(undefined)
  const [count, setCount] = useState(0)
  useEffect(() => { setPost(undefined); api.get(`/posts/${id}`).then((r) => { setPost(r.data.post); setCount(r.data.post.comment_count) }).catch(() => setPost(null)) }, [id])
  if (post === undefined) return <PostSkeleton />
  if (post === null) return (
    <div className="rounded-2xl border border-dashed border-black/15 px-6 py-16 text-center dark:border-white/15">
      <h1 className="font-display text-2xl font-extrabold">This post isn't available</h1>
      <p className="mt-2 text-sm text-ink-soft dark:text-white/60">It may have been deleted, or the account is private.</p>
      <Link to="/" className="btn-primary mt-5">Back to home</Link>
    </div>
  )
  return (
    <div className="space-y-5">
      <PostCard post={{ ...post, comment_count: count }} detail onDeleted={() => nav('/', { replace: true })} />
      <section className="flex max-h-[600px] flex-col rounded-2xl border border-black/10 p-4 dark:border-night-line" aria-label="Comments">
        <h2 className="mb-3 font-semibold">Comments ({count})</h2>
        <CommentsPanel postId={post.id} onCountChange={(d) => setCount((c) => c + d)} />
      </section>
    </div>
  )
}
