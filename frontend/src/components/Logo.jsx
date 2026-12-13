export default function Logo({ size = 28, withName = true }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#3d5afe" />
        <path d="M16 5l2.6 8.4L27 16l-8.4 2.6L16 27l-2.6-8.4L5 16l8.4-2.6z" fill="#ffb020" />
      </svg>
      {withName && <span className="font-display text-2xl font-extrabold tracking-tight">Glint</span>}
    </span>
  )
}
