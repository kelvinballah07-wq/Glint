import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import ConversationList from '../components/chat/ConversationList'
import ChatWindow from '../components/chat/ChatWindow'
import NewChatModal from '../components/chat/NewChatModal'
import { useSocketEvent } from '../context/RealtimeContext'
import api from '../services/api'

export default function Messages() {
  const { conversationId } = useParams()
  const nav = useNavigate()
  const cid = conversationId ? Number(conversationId) : null
  const [convs, setConvs] = useState(null)
  const [active, setActive] = useState(undefined)   // undefined = loading, false = not found
  const [newChat, setNewChat] = useState(false)
  const timer = useRef(null)

  const loadList = useCallback(() => api.get('/conversations').then((r) => setConvs(r.data.conversations)).catch(() => setConvs([])), [])
  const refresh = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(loadList, 250) }, [loadList])
  useEffect(() => { loadList(); return () => clearTimeout(timer.current) }, [loadList])
  useSocketEvent('message:new', refresh)
  useSocketEvent('message:deleted', refresh)
  useSocketEvent('message:read', refresh)
  useEffect(() => {
    if (!cid) { setActive(undefined); return }
    setActive(undefined)
    api.get(`/conversations/${cid}`).then((r) => setActive(r.data.conversation)).catch(() => setActive(false))
  }, [cid])
  useEffect(() => { if (cid) refresh() }, [cid]) // eslint-disable-line   // opening a chat clears its unread dot

  return (
    <div className="flex h-[calc(100dvh-9.5rem)] overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-night-line dark:bg-night md:h-[calc(100dvh-2.25rem)]">
      <aside className={`${cid ? 'hidden md:flex' : 'flex'} w-full flex-col border-r border-black/10 dark:border-night-line md:w-[340px] md:shrink-0`}>
        <ConversationList convs={convs} activeId={cid} onNew={() => setNewChat(true)} />
      </aside>
      <section className={`${cid ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>
        {!cid ? (
          <div className="grid flex-1 place-items-center px-6 text-center">
            <div><span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full border-2 border-ink dark:border-white"><MessageCircle size={30} /></span>
              <h2 className="font-display text-xl font-extrabold">Your messages</h2>
              <p className="mt-1 text-sm text-ink-soft dark:text-white/60">Send photos and posts to a friend.</p>
              <button onClick={() => setNewChat(true)} className="btn-primary mt-4">Send a message</button></div>
          </div>
        ) : active === undefined ? <p className="m-auto text-sm text-ink-soft">Loading…</p>
          : active === false ? <div className="m-auto text-center"><p className="font-semibold">This conversation isn't available.</p><button onClick={() => nav('/messages')} className="btn-primary mt-4">Back to messages</button></div>
          : <ChatWindow key={cid} conversation={active} onBack={() => nav('/messages')} />}
      </section>
      {newChat && <NewChatModal onClose={() => setNewChat(false)} onPicked={(c) => { setNewChat(false); nav(`/messages/${c.id}`) }} />}
    </div>
  )
}
