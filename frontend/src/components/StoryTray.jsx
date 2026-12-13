import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import Avatar from './Avatar'
import StoryViewer from './StoryViewer'
import StoryComposer from './StoryComposer'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

export default function StoryTray() {
  const { user } = useAuth()
  const [groups, setGroups] = useState(null)
  const [open, setOpen] = useState(null)
  const [composer, setComposer] = useState(false)
  const load = useCallback(() => api.get('/stories').then((r) => setGroups(r.data.groups)).catch(() => setGroups([])), [])
  useEffect(() => { load() }, [load])

  const markViewed = (id) => setGroups((gs) => gs.map((g) => { const stories = g.stories.map((s) => (s.id === id ? { ...s, viewed: true } : s)); return { ...g, stories, has_unviewed: stories.some((s) => !s.viewed) } }))
  const removeStory = (id) => setGroups((gs) => gs.map((g) => ({ ...g, stories: g.stories.filter((s) => s.id !== id) })).filter((g) => g.stories.length))
  const mineIdx = groups?.findIndex((g) => g.user.is_me) ?? -1
  const ring = (unviewed) => (unviewed ? 'bg-gradient-to-tr from-glint to-glint-glow' : 'bg-black/15 dark:bg-white/20')

  if (groups === null) return <div className="mb-5 flex gap-4 overflow-hidden px-1">{[...Array(5)].map((_, i) => <div key={i} className="h-[72px] w-[72px] shrink-0 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />)}</div>
  return (
    <>
      <div className="mb-5 flex gap-4 overflow-x-auto px-1 pb-2" role="list" aria-label="Stories">
        <div role="listitem" className="flex w-[76px] shrink-0 flex-col items-center gap-1.5">
          <div className="relative">
            <button onClick={() => (mineIdx >= 0 ? setOpen(mineIdx) : setComposer(true))} aria-label={mineIdx >= 0 ? 'View your story' : 'Add to your story'} className={`rounded-full p-[3px] ${mineIdx >= 0 ? ring(true) : ''}`}>
              <span className="block rounded-full bg-white p-[2px] dark:bg-night"><Avatar user={user} size={64} /></span>
            </button>
            <button onClick={() => setComposer(true)} aria-label="Add a story" className="absolute bottom-0 right-0 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-glint text-white dark:border-night"><Plus size={14} strokeWidth={3} /></button>
          </div>
          <span className="w-full truncate text-center text-xs">Your story</span>
        </div>
        {groups.map((g, i) => g.user.is_me ? null : (
          <button key={g.user.id} role="listitem" onClick={() => setOpen(i)} className="flex w-[76px] shrink-0 flex-col items-center gap-1.5">
            <span className={`rounded-full p-[3px] ${ring(g.has_unviewed)}`}><span className="block rounded-full bg-white p-[2px] dark:bg-night"><Avatar user={g.user} size={64} /></span></span>
            <span className={`w-full truncate text-center text-xs ${g.has_unviewed ? 'font-semibold' : 'text-ink-soft dark:text-white/50'}`}>{g.user.username}</span>
          </button>
        ))}
      </div>
      {open !== null && groups[open] && <StoryViewer groups={groups} startGroup={open} onClose={() => { setOpen(null); load() }} onViewed={markViewed} onDeleted={removeStory} />}
      {composer && <StoryComposer onClose={() => setComposer(false)} onCreated={load} />}
    </>
  )
}
