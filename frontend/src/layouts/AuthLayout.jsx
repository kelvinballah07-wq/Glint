import { Link } from 'react-router-dom'
import Logo from '../components/Logo'

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-glint p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo />
        <div>
          <p className="font-display text-6xl font-extrabold leading-[1.02] tracking-tight">Share the moment, not the noise.</p>
          <p className="mt-5 max-w-md text-lg text-white/80">Photos, stories and reels from the people you actually care about.</p>
        </div>
        <svg className="absolute -right-24 -top-24 opacity-20" width="420" height="420" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 2l3 10.4L30 16l-11 3.6L16 30l-3-10.4L2 16l11-3.6z" fill="#ffb020" />
        </svg>
        <p className="text-sm text-white/60">© {new Date().getFullYear()} Glint</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Link to="/login"><Logo /></Link></div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-ink-soft dark:text-white/60">{subtitle}</p>}
          <div className="mt-7">{children}</div>
          {footer && <p className="mt-6 text-center text-sm text-ink-soft dark:text-white/60">{footer}</p>}
        </div>
      </main>
    </div>
  )
}
