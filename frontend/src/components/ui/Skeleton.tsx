import { Skeleton } from '../../v2/kit'

export { Skeleton }

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="rounded-xl border border-v2-line bg-v2-card p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-2 h-5 w-40" />
          <Skeleton className="mt-3 h-3 w-full" />
        </div>
      ))}
    </div>
  )
}
