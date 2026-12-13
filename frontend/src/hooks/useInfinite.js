import { useCallback, useEffect, useRef, useState } from 'react'
import { errorOf } from '../services/api'

// fetchPage(cursor) -> { items, next }.  next === null/undefined means no more pages.
export default function useInfinite(fetchPage, deps = []) {
  const [items, setItems] = useState([])
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const busy = useRef(false), gen = useRef(0), cursor = useRef(null), fetchRef = useRef(fetchPage), sentinel = useRef(null)
  fetchRef.current = fetchPage

  const load = useCallback(async (reset = false) => {
    if (busy.current && !reset) return
    const mine = reset ? ++gen.current : gen.current
    busy.current = true; setLoading(true)
    try {
      const { items: next, next: nc } = await fetchRef.current(reset ? null : cursor.current)
      if (mine !== gen.current) return
      setItems((p) => (reset ? next : [...p, ...next])); cursor.current = nc ?? null; setDone(nc == null); setError('')
    } catch (e) {
      if (mine === gen.current) { setError(errorOf(e).message); setDone(true) }
    } finally {
      if (mine === gen.current) { busy.current = false; setLoading(false) }
    }
  }, [])

  useEffect(() => { cursor.current = null; setDone(false); setItems([]); load(true) }, deps) // eslint-disable-line

  useEffect(() => {
    const el = sentinel.current
    if (!el || done) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !busy.current) load(false) }, { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [done, items.length, loading, load])

  return { items, setItems, done, loading, error, sentinel, reload: () => load(true) }
}
