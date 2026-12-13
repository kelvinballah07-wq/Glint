export default function PagePlaceholder({ icon: Icon, title, text, stage }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-black/15 px-6 py-24 text-center dark:border-white/15">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-glint/10 text-glint"><Icon size={26} /></span>
      <h1 className="font-display text-2xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-2 max-w-sm text-sm text-ink-soft dark:text-white/60">{text}</p>
      {stage && <p className="mt-4 rounded-full bg-black/5 px-3 py-1 text-xs font-medium dark:bg-white/10">Arrives in Stage {stage}</p>}
    </div>
  )
}
