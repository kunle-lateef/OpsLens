'use client';

import { usePathname, useRouter } from 'next/navigation';

import {
  AUDIT_PERIODS,
  auditFiltersQuery,
  type AuditFilters,
} from '@/lib/audit-log-filters';
import { cn } from '@/lib/cn';

import { SELECT_CLASSES } from './fieldStyles';

export function AuditFiltersBar({
  filters,
  people,
  categories,
}: {
  filters: AuditFilters;
  people: { id: string; label: string }[];
  categories: { value: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();

  function update(next: Partial<AuditFilters>) {
    router.push(`${pathname}?${auditFiltersQuery({ ...filters, ...next })}`);
  }

  const select = cn(SELECT_CLASSES, 'h-(--space-9) w-auto min-w-36');

  return (
    <div
      role="group"
      aria-label="Filter the audit log"
      className="flex flex-wrap gap-(--space-2)"
    >
      <select
        aria-label="Person"
        value={filters.person ?? ''}
        onChange={(e) => update({ person: e.target.value || null })}
        className={select}
      >
        <option value="">All people</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Action"
        value={filters.category ?? ''}
        onChange={(e) =>
          update({
            category: (e.target.value || null) as AuditFilters['category'],
          })
        }
        className={select}
      >
        <option value="">All actions</option>
        {categories.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Period"
        value={filters.days ?? 'all'}
        onChange={(e) =>
          update({
            days:
              e.target.value === 'all'
                ? null
                : (Number(e.target.value) as AuditFilters['days']),
          })
        }
        className={select}
      >
        <option value="all">All time</option>
        {AUDIT_PERIODS.map((days) => (
          <option key={days} value={days}>
            Last {days} days
          </option>
        ))}
      </select>
    </div>
  );
}
