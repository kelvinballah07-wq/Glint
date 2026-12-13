import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import api, { tokenStore } from '../services/api'
import { useAuth } from './AuthContext'

const Ctx = createContext(null)

// One socket per logged-in session. The server pushes badge counts, presence and chat events.
export function RealtimeProvider({ children }) {
  const { user } = useAuth()
  const [socket, setSocket] = useState(null)
  const [counts, setCounts] = useState({ messages: 0, notifications: 0 })
  const [presence, setPresence] = useState({})

  useEffect(() => {
    const s = io(import.meta.env.VITE_API_URL || window.location.origin, { auth: { token: tokenStore.get() } })
    s.on('counts', setCounts)
    s.on('presence', (p) => setPresence((o) => ({ ...o, [p.user_id]: p })))
    api.get('/counts').then((r) => setCounts(r.data)).catch(() => {})   // don't wait for the socket for the first paint
    setSocket(s)
    return () => { s.disconnect(); setSocket(null) }
  }, [user.id])

  const value = useMemo(() => ({ socket, counts, presence }), [socket, counts, presence])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useRealtime = () => useContext(Ctx)

export function useSocketEvent(event, handler) {
  const { socket } = useRealtime()
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    if (!socket) return
    const fn = (...a) => ref.current(...a)
    socket.on(event, fn)
    return () => socket.off(event, fn)
  }, [socket, event])
}
