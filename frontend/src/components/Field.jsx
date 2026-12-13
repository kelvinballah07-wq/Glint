import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function Field({ label, error, type = 'text', hint, ...props }) {
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <span className="relative block">
        <input
          className={`input ${isPw ? 'pr-11' : ''} ${error ? '!border-red-500' : ''}`}
          type={isPw && show ? 'text' : type}
          aria-invalid={!!error}
          {...props}
        />
        {isPw && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink dark:hover:text-white">
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </span>
      {error ? <span className="mt-1 block text-xs text-red-500" role="alert">{error}</span>
        : hint && <span className="mt-1 block text-xs text-ink-soft dark:text-white/50">{hint}</span>}
    </label>
  )
}
