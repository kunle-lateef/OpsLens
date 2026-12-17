import { startOfDayInZone } from '@/lib/brief-window';

// The records behind an evidence row (UX audit item 5): wording and small
// rules shared by the evidence table, the records panel and the query in
// lib/evidence-records-data.ts. Pure, so it's unit-tested.

export type EvidenceKind = 'Measured' | 'Observation';

/** A row with a number is Measured; one without is an Observation. */
export function evidenceKind(metricValue: number | null): EvidenceKind {
  return metricValue === null ? 'Observation' : 'Measured';
}

/**
 * The Records cell. `count` is null for a row written before OpsLens
 * checked record references — it was never linked, which is different
 * from a checked row that cites nothing.
 */
export function recordsLabel(count: number | null): string {
  if (count === null) return 'Not linked to records';
  if (count === 0) return 'No records cited';
  return `${count.toLocaleString('en-GB')} ${count === 1 ? 'record' : 'records'}`;
}

/**
 * The AI's own figure when it's a whole number that doesn't match the
 * records it cites — the panel shows both rather than pick one. Null when
 * they agree or when the figure isn't a count (a rate, an average).
 */
export function claimedMismatch(
  metricValue: number | null,
  linked: number,
): number | null {
  if (metricValue === null || linked === 0) return null;
  if (!Number.isInteger(metricValue)) return null;
  return metricValue === linked ? null : metricValue;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole calendar days from `due` to `done` in the zone; 0 or more. */
export function calendarDaysBetween(
  due: Date,
  done: Date,
  timeZone: string,
): number {
  const days = Math.round(
    (startOfDayInZone(done, timeZone).getTime() -
      startOfDayInZone(due, timeZone).getTime()) /
      DAY_MS,
  );
  return Math.max(0, days);
}

/** "13 Sept" — a day without the weekday, for dense record rows. */
export function formatDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
  }).format(date);
}

/** "28 Aug – 13 Sept", or one day when they match. */
export function formatDayRange(
  first: Date,
  last: Date,
  timeZone: string,
): string {
  const a = formatDay(first, timeZone);
  const b = formatDay(last, timeZone);
  return a === b ? a : `${a} – ${b}`;
}

/** An Evidence row's linked-record count: null when never checked. */
export function recordCountOf(row: {
  recordsChecked: boolean;
  _count: { records: number };
}): number | null {
  return row.recordsChecked ? row._count.records : null;
}
