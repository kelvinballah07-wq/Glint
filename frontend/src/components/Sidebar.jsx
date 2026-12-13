import { NavLink } from 'react-router-dom'
import Logo from './Logo'
import Avatar from './Avatar'
import MoreMenu from './MoreMenu'
import { NAV_ITEMS } from '../utils/nav'
import { useAuth } from '../context/AuthContext'
import { useRealtime } from '../context/RealtimeContext'

export function Badge({ count }) {
  if (!count) return null
  return <span className="absolute -right-1.5 -top-1.5 grid min-w-[18px] place-items-center rounded-full bg-red-500 px-1 text-[11px] font-semibold leading-[18px] text-white">{count > 99 ? '99+' : count}</span>
}

export const linkClass = ({ isActive }) =>
  `flex items-center gap-4 rounded-xl px-3 py-3 transition hover:bg-black/5 dark:hover:bg-white/10 ${isActive ? 'font-bold' : ''}`

export default function Sidebar() {
  const { user } = useAuth()
  const { counts } = useRealtime()
  return (
    <nav aria-label="Main" className="fixed inset-y-0 left-0 z-20 hidden w-[72px] flex-col border-r border-black/10 bg-white px-3 py-5 dark:border-night-line dark:bg-night md:flex xl:w-60">
      <NavLink to="/" className="mb-6 flex items-center px-3 py-2" aria-label="Glint home">
        <span className="xl:hidden"><Logo withName={false} size={30} /></span>
        <span className="hidden xl:inline"><Logo /></span>
      </NavLink>
      <div className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink key={to} to={to} end={end} className={linkClass} title={label}>
            {({ isActive }) => (<>
              <span className="relative"><Icon size={26} strokeWidth={isActive ? 2.6 : 2} />{badge && <Badge count={counts[badge]} />}</span>
              <span className="hidden text-[15px] xl:inline">{label}</span>
            </>)}
          </NavLink>
        ))}
        <NavLink to={`/u/${user.username}`} className={linkClass} title="Profile">
          {({ isActive }) => (<>
            <Avatar user={user} size={26} className={isActive ? 'ring-2 ring-ink dark:ring-white' : ''} />
            <span className="hidden text-[15px] xl:inline">Profile</span>
          </>)}
        </NavLink>
      </div>
      <MoreMenu />
    </nav>
  )
}
