export default function PostSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-black/10 dark:border-night-line" aria-hidden="true">
      <div className="flex items-center gap-3 p-4"><div className="h-9 w-9 rounded-full bg-black/10 dark:bg-white/10" /><div className="h-3 w-28 rounded bg-black/10 dark:bg-white/10" /></div>
      <div className="aspect-square bg-black/10 dark:bg-white/10" />
      <div className="space-y-2 p-4"><div className="h-3 w-24 rounded bg-black/10 dark:bg-white/10" /><div className="h-3 w-48 rounded bg-black/10 dark:bg-white/10" /></div>
    </div>
  )
}
