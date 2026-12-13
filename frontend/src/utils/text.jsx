import { Link } from 'react-router-dom'

// Turns #hashtags and @mentions into links. Mirrors the backend parsing (trailing dots aren't part of a username).
export function RichText({ text }) {
  const parts = (text || '').split(/(#[\p{L}\p{N}_]{1,50}|@[a-zA-Z0-9._]{3,30})/gu)
  return parts.map((part, i) => {
    if (/^#/.test(part)) return <Link key={i} to={`/search?q=${encodeURIComponent(part)}`} className="text-glint hover:underline">{part}</Link>
    const m = part.match(/^@([a-zA-Z0-9._]+?)(\.*)$/)
    if (m) return <span key={i}><Link to={`/u/${m[1].toLowerCase()}`} className="text-glint hover:underline">@{m[1]}</Link>{m[2]}</span>
    return <span key={i}>{part}</span>
  })
}
