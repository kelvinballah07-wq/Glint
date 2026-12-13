import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'

const OPTIONS = [{ v: 'light', label: 'Light', icon: Sun }, { v: 'dark', label: 'Dark', icon: Moon }, { v: 'system', label: 'System', icon: Monitor }]

export default function ThemePicker() {
  const { theme, setTheme } = useTheme()
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-1 rounded-xl bg-black/5 p-1 dark:bg-white/10">
      {OPTIONS.map(({ v, label, icon: Icon }) => (
        <button key={v} role="radio" aria-checked={theme === v} onClick={() => setTheme(v)}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${theme === v ? 'bg-white shadow-sm dark:bg-night-raised' : 'text-ink-soft hover:text-ink dark:text-white/60 dark:hover:text-white'}`}>
          <Icon size={14} /> {label}
        </button>
      ))}
    </div>
  )
}
