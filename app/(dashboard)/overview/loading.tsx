import { Skeleton } from '@/components/ui/Skeleton';

// Shown by Next.js while OverviewPage's server-side fetch is in flight.
// Shapes mirror the real layout — lead and figures, recommendation card,
// ranked rows, health margin — so nothing jumps once content arrives.
export default function OverviewLoading() {
  return (
    <div className="flex flex-col gap-(--space-10) xl:flex-row xl:items-start xl:gap-(--space-16)">
      <div className="flex max-w-3xl min-w-0 flex-1 flex-col gap-(--space-7)">
        <div className="flex flex-col gap-(--space-3-5)">
          <Skeleton className="h-(--space-4) w-(--space-48)" />
          <Skeleton className="h-(--space-9) w-4/5" />
          <Skeleton className="h-(--space-24) w-full rounded-(--radius-lg)" />
          <Skeleton className="h-(--space-12) w-full" />
        </div>
        <Skeleton className="h-(--space-56) w-full rounded-(--radius-lg)" />
        <div className="flex flex-col gap-(--space-2)">
          <Skeleton className="h-(--space-6) w-(--space-40)" />
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-(--space-14) w-full" />
          ))}
        </div>
      </div>
      <div className="flex w-full shrink-0 flex-col gap-(--space-3) xl:w-(--space-80)">
        <Skeleton className="h-(--space-4) w-(--space-32)" />
        <Skeleton className="h-(--space-12) w-(--space-24)" />
        <Skeleton className="h-(--space-14) w-full" />
        <Skeleton className="h-(--space-48) w-full" />
      </div>
    </div>
  );
}
