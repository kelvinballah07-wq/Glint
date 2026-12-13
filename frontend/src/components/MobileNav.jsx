import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Clapperboard, Compass, Heart, Home, LogOut, Menu, MessageCircle, PlusSquare, Search, Settings } from 'lucide-react'
import ThemePicker from './ThemePicker'
import Logo from './Logo'
import Avatar from './Avatar'
import { Badge } from './Sidebar'
import { useAuth } from '../context/AuthContext'
import { useRealtime } from '../context/RealtimeContext'

function MobileMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const { logout } = useAuth()
  useEffect(() => {
    if (!open) return
    // pointerdown works for touch on iOS Safari; a plain click-outside listener can miss taps on non-interactive areas
    const close = (e) => (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) && setOpen(false)
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [open])
  const row = 'flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm active:bg-black/5 dark:active:bg-white/10'
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open} aria-haspopup="menu" className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"><Menu size={22} /></button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-2 w-64 rounded-2xl border border-black/10 bg-white p-2 shadow-xl dark:border-night-line dark:bg-night-raised">
          <div className="px-3 pb-2 pt-1"><p className="mb-2 text-xs font-medium text-ink-soft dark:text-white/50">Appearance</p><ThemePicker /></div>
          <Link to="/settings" role="menuitem" onClick={() => setOpen(false)} className={row}><Settings size={18} /> Settings</Link>
          <button role="menuitem" onClick={logout} className={row}><LogOut size={18} /> Log out</button>
        </div>
      )}
    </div>
  )
}

export function MobileTopBar() {
  const { counts } = useRealtime()
  const icon = 'relative grid h-10 w-10 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10'
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-black/10 bg-white/90 px-4 py-2 backdrop-blur dark:border-night-line dark:bg-night/90 md:hidden">
      <Link to="/" aria-label="Glint home"><Logo size={26} /></Link>
      <div className="flex items-center">
        <Link to="/search" className={icon} aria-label="Search"><Search size={22} /></Link>
        <Link to="/notifications" className={icon} aria-label="Notifications"><Heart size={22} /><Badge count={counts.notifications} /></Link>
        <Link to="/messages" className={icon} aria-label="Messages"><MessageCircle size={22} /><Badge count={counts.messages} /></Link>
        <MobileMenu />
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
