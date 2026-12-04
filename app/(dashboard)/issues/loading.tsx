import { Skeleton } from '@/components/ui/Skeleton';

// Shown while IssuesPage's server query is in flight. Mirrors the split
// view (toolbar, list, preview pane) so nothing shifts once data loads.
export default function IssuesLoading() {
  return (
    <div className="-m-(--space-6) flex flex-col md:-mx-(--space-12) md:-my-(--space-8) lg:h-[calc(100%+var(--space-16))]">
      <div className="flex flex-col gap-(--space-3) border-b border-(--color-border-subtle) px-(--space-6) py-(--space-4)">
        <Skeleton className="h-(--space-5) w-(--space-40)" />
        <Skeleton className="h-(--space-8) w-3/5" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-full flex-col gap-(--space-2) p-(--space-5) lg:w-(--space-96) lg:border-r lg:border-(--color-border-subtle)">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <Skeleton key={row} className="h-(--space-14) w-full" />
          ))}
        </div>
        <div className="hidden flex-1 flex-col gap-(--space-4) px-(--space-10) pt-(--space-7) lg:flex">
          <Skeleton className="h-(--space-5) w-(--space-48)" />
          <Skeleton className="h-(--space-9) w-3/4" />
          <Skeleton className="h-(--space-16) w-full rounded-(--radius-lg)" />
          <Skeleton className="h-(--space-24) w-full" />
          <Skeleton className="h-(--space-40) w-full" />
        </div>
      </div>
    </div>
  );
}
