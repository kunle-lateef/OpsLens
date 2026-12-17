import Link from 'next/link';

import { ArrowRight } from '@/components/ui/icons';
import {
  describeWeekChange,
  formatMoney,
  formatWhen,
} from '@/lib/brief-format';
import { formatWindowRange, weekParam } from '@/lib/brief-window';
import { cn } from '@/lib/cn';
import type { KeyFigures as KeyFiguresData } from '@/lib/morning-brief';

type KeyFiguresProps = {
  figures: KeyFiguresData;
  now: Date;
  timeZone: string;
  className?: string;
};

type Figure = {
  value: string;
  unit: string;
  detail: string;
  href: string;
};

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many;
}

function lateDeliveriesFigure(
  { window, lateDeliveries }: KeyFiguresData,
  now: Date,
  timeZone: string,
): Figure {
  if (!lateDeliveries) {
    return {
      value: '—',
      unit: 'late deliveries',
      detail: 'No delivery data yet',
      href: '/data',
    };
  }
  // No deliveries in these days at all: "0 late" would read as good news
  // when there's simply nothing to count.
  if (lateDeliveries.deliveriesInWindow === 0) {
    const { lastDeliveryAt } = lateDeliveries;
    return {
      value: '—',
      unit: 'late deliveries',
      detail:
        lastDeliveryAt && lastDeliveryAt < window.start
          ? `No deliveries since ${formatWhen(now, lastDeliveryAt, timeZone)}`
          : 'No deliveries in these days',
      href: '/departments/logistics',
    };
  }
  return {
    value: String(lateDeliveries.thisWeek),
    unit: plural(lateDeliveries.thisWeek, 'late delivery', 'late deliveries'),
    detail: describeWeekChange(
      lateDeliveries.thisWeek,
      lateDeliveries.lastWeek,
      !window.isCurrent,
    ),
    href: '/departments/logistics',
  };
}

function toFigures(
  figures: KeyFiguresData,
  now: Date,
  timeZone: string,
): Figure[] {
  const { stock, overdueInvoices } = figures;
  return [
    lateDeliveriesFigure(figures, now, timeZone),
    stock
      ? {
          value: String(stock.atZero),
          unit: plural(stock.atZero, 'SKU at zero', 'SKUs at zero'),
          detail:
            stock.belowReorder === 0
              ? 'None below reorder level'
              : `${stock.belowReorder} more below reorder level`,
          href: '/departments/inventory',
        }
      : {
          value: '—',
          unit: 'SKUs at zero',
          detail: 'No inventory data yet',
          href: '/data',
        },
    overdueInvoices.count === 0
      ? {
          value: '0',
          unit: 'invoices overdue',
          detail: 'Nothing overdue',
          href: '/departments/finance',
        }
      : {
          value: formatMoney(overdueInvoices.amount, overdueInvoices.currency),
          unit: 'overdue now',
          detail: overdueInvoices.topCustomer
            ? `${overdueInvoices.topCustomer.name} · ${overdueInvoices.topCustomer.count} of ${overdueInvoices.count} ${plural(overdueInvoices.count, 'invoice', 'invoices')}`
            : `${overdueInvoices.count} ${plural(overdueInvoices.count, 'invoice', 'invoices')}`,
          href: '/departments/finance',
        },
  ];
}

const LINK_CLASS =
  'text-(--color-brand-accent) hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

/**
 * Which days the figures count, above the tiles (Figma "Brief · trust
 * fixes"). Late deliveries counts the window; stock and overdue invoices are
 * always as of now, which the line says when an earlier week is shown.
 */
function WindowLine({
  figures,
  timeZone,
}: {
  figures: KeyFiguresData;
  timeZone: string;
}) {
  const { window, lateDeliveries } = figures;
  const range = formatWindowRange(window, timeZone);
  const earlier = lateDeliveries?.lastActiveWeek;

  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-(--space-4) gap-y-(--space-1) text-(--color-text-tertiary) [font:var(--font-caption)]">
      <p>
        {window.isCurrent
          ? `Last 7 days, ${range}`
          : `Deliveries from ${range} · stock and invoices as of today`}
      </p>
      {window.isCurrent ? (
        earlier && (
          <Link
            href={`/overview?week=${weekParam(earlier, timeZone)}`}
            className={LINK_CLASS}
          >
            Show {formatWindowRange(earlier, timeZone)}, the last week with
            deliveries →
          </Link>
        )
      ) : (
        <Link href="/overview" className={LINK_CLASS}>
          Back to this week
        </Link>
      )}
    </div>
  );
}

/**
 * The Morning Brief's three counted figures (Figma "Lead · three figures").
 * Every number here is counted from the organization's own rows — none is
 * AI-written — and each one links to the department page that lists those
 * rows. Side by side from sm up; stacked with a chevron on phones.
 */
export function KeyFigures({
  figures,
  now,
  timeZone,
  className,
}: KeyFiguresProps) {
  return (
    <div className={cn('flex flex-col gap-(--space-2)', className)}>
      <WindowLine figures={figures} timeZone={timeZone} />
      <ul
        aria-label="Key figures"
        className="grid grid-cols-1 overflow-hidden rounded-(--radius-lg) border border-(--color-border-subtle) sm:grid-cols-3"
      >
        {toFigures(figures, now, timeZone).map((figure, index) => (
          <li
            key={figure.unit}
            className={cn(
              index > 0 &&
                'border-t border-(--color-border-subtle) sm:border-t-0 sm:border-l',
            )}
          >
            <Link
              href={figure.href}
              className="flex h-full items-center gap-(--space-3) px-(--space-4) py-(--space-3-5) transition-colors duration-150 hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none focus-visible:ring-inset motion-reduce:transition-none"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-(--space-1)">
                <span className="flex flex-wrap items-baseline gap-x-(--space-2)">
                  <span className="text-(--color-text-primary) tabular-nums [font:var(--font-h1)]">
                    {figure.value}
                  </span>
                  <span className="text-(--color-text-secondary) [font:var(--font-body)]">
                    {figure.unit}
                  </span>
                </span>
                <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                  {figure.detail}
                </span>
              </span>
              <ArrowRight
                size={16}
                aria-hidden="true"
                className="shrink-0 text-(--color-text-tertiary) sm:hidden"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
