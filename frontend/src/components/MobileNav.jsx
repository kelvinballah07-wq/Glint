import { Link, NavLink } from 'react-router-dom'
import { Clapperboard, Compass, Heart, Home, MessageCircle, PlusSquare, Search } from 'lucide-react'
import Logo from './Logo'
import Avatar from './Avatar'
import { Badge } from './Sidebar'
import { useAuth } from '../context/AuthContext'
import { useRealtime } from '../context/RealtimeContext'
import MoreMenu from './MoreMenu'

export function MobileTopBar() {
  const { counts } = useRealtime()
  const icon = 'relative grid h-10 w-10 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10'

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-black/10 bg-white/90 px-4 py-2 backdrop-blur dark:border-night-line dark:bg-night/90 md:hidden">
      <Link to="/" aria-label="Glint home">
        <Logo size={26} />
      </Link>

      <div className="flex items-center">
        <Link to="/search" className={icon} aria-label="Search">
          <Search size={22} />
        </Link>

        <Link to="/notifications" className={icon} aria-label="Notifications">
          <Heart size={22} />
          <Badge count={counts.notifications} />
        </Link>

        <Link to="/messages" className={icon} aria-label="Messages">
          <MessageCircle size={22} />
          <Badge count={counts.messages} />
        </Link>

        <div className="ml-1">
          <MoreMenu mobile />
        </div>
      </div>
    </header>
  )
}

export function BottomNav() {
  const { user } = useAuth()
  const items = [{ to: '/', icon: Home, label: 'Home', end: true }, { to: '/explore', icon: Compass, label: 'Explore' }, { to: '/create', icon: PlusSquare, label: 'Create' }, { to: '/reels', icon: Clapperboard, label: 'Reels' }]
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-black/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-night-line dark:bg-night/95 md:hidden">
      {items.map(({ to, icon: Icon, label, end }) => (
        <NavLink key={to} to={to} end={end} aria-label={label} className={({ isActive }) => `grid h-14 w-16 place-items-center ${isActive ? 'text-ink dark:text-white' : 'text-ink-soft dark:text-white/50'}`}>
          {({ isActive }) => <Icon size={26} strokeWidth={isActive ? 2.6 : 2} />}
        </NavLink>
      ))}
      <NavLink to={`/u/${user.username}`} aria-label="Profile" className="grid h-14 w-16 place-items-center">
        {({ isActive }) => <Avatar user={user} size={28} className={isActive ? 'ring-2 ring-ink dark:ring-white' : ''} />}
      </NavLink>
    </nav>
  )
}
