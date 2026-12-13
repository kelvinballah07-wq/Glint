
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LogOut, Menu, Settings } from 'lucide-react'
import ThemePicker from './ThemePicker'
import { useAuth } from '../context/AuthContext'

export default function MoreMenu({ mobile = false }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const { logout } = useAuth()

  useEffect(() => {
    if (!open) return

    const close = (e) => {
      if (
        e.type === 'keydown'
          ? e.key === 'Escape'
          : !ref.current?.contains(e.target)
      ) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', close)
    document.addEventListener('touchstart', close)
    document.addEventListener('keydown', close)

    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('touchstart', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const row = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-black/5 dark:hover:bg-white/10'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="More options"
        title="More"
        className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-black/5 dark:hover:bg-white/10"
      >
        <Menu size={26} />
        {!mobile && <span className="hidden text-[15px] xl:inline">More</span>}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-50 w-64 rounded-2xl border border-black/10 bg-white p-2 shadow-xl dark:border-night-line dark:bg-night-raised ${
            mobile
              ? 'right-0 top-full mt-2'
              : 'bottom-full left-0 mb-2'
          }`}
        >
          <div className="px-3 pb-2 pt-1">
            <p className="mb-2 text-xs font-medium text-ink-soft dark:text-white/50">
              Appearance
            </p>
            <ThemePicker />
          </div>

          <Link
            to="/settings"
            onClick={() => setOpen(false)}
            className={row}
            role="menuitem"
          >
            <Settings size={18} />
            Settings
          </Link>

          <button
            onClick={logout}
            className={row}
            role="menuitem"
          >
            <LogOut size={18} />
            Log out
          </button>
        </div>
      )}
    </div>
  )
}
