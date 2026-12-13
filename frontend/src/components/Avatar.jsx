import { useEffect, useState } from 'react'
import { mediaUrl } from '../utils/media'

export default function Avatar({ user, size = 40, className = '' }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [user?.profile_picture])
  const initials = (user?.full_name || user?.username || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const style = { width: size, height: size, fontSize: size * 0.38 }
  return user?.profile_picture && !failed ? (
    <img src={mediaUrl(user.profile_picture)} alt="" onError={() => setFailed(true)} style={style} className={`shrink-0 rounded-full object-cover ${className}`} />
  ) : (
    <span style={style} className={`grid shrink-0 place-items-center rounded-full bg-glint/15 font-semibold text-glint ${className}`} aria-hidden="true">{initials}</span>
  )
}
