import Link from 'next/link';

import { cn } from '@/lib/cn';

// Labels a sample workspace (Organization.isSample) so its made-up issues and
// figures are never taken for a real business's (Figma "Brief · trust
// fixes"). Amber is the status-high colour, tinted for the band and solid
// for the button with black text, the same contrast rule SeverityBadge uses.
// Not dismissible: it stays as long as the workspace is a sample.

export function SampleDataBanner({ className }: { className?: string }) {
  return (
    <div
      role="note"
      aria-label="Sample data"
      className={cn(
        'flex shrink-0 items-center justify-between gap-(--space-3) border-b border-[color-mix(in_srgb,var(--color-high)_45%,transparent)] bg-[color-mix(in_srgb,var(--color-high)_22%,transparent)] px-(--space-4) py-(--space-2) md:px-(--space-8)',
        className,
      )}
    >
      <p className="min-w-0 text-(--color-text-primary) [font:var(--font-label-md)]">
        <span className="sm:hidden">Sample data · made-up demo</span>
        <span className="hidden sm:inline">
          Sample data.{' '}
          <span className="text-(--color-text-secondary) [font:var(--font-body)]">
            The issues, figures and reports in this workspace are made up.
          </span>
        </span>
      </p>
      <Link
        href="/data"
        className="shrink-0 rounded-(--radius-md) bg-(--color-high) px-(--space-3) py-(--space-1-5) text-black [font:var(--font-label-md)] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
      >
        <span className="sm:hidden">Use my data</span>
        <span className="hidden sm:inline">Upload your own files</span>
      </Link>
    </div>
  );
}

/** A small "Demo" pill shown beside a sample workspace's name. */
export function DemoTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-(--radius-full) bg-(--color-high) px-(--space-1-5) text-black [font:var(--font-label)]',
        className,
      )}
    >
      Demo
    </span>
  );
}
