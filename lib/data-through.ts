import { formatWhen } from '@/lib/brief-format';
import { startOfDayInZone } from '@/lib/brief-window';
import type { DataTypeKey } from '@/lib/data-sources';

// How current an organization's data is (UX audit item 4): one "data
// through" date per kind of record, read from the records' own dates —
// never from when a file was imported, which says nothing about how recent
// the records in it are. The top bar, Data, Departments and Reports all
// read these, so they can't disagree. Pure, so it's unit-tested; the query
// is lib/data-through-data.ts.

/** Older than this many days, data counts as out of date. */
export const STALE_AFTER_DAYS = 3;

/** The newest record date per kind of record; null when it has none. */
export type DataThroughByType = Partial<Record<DataTypeKey, Date | null>>;

export type DataThrough = {
  /** The newest record date across every kind of record. */
  at: Date;
  /** Which kind of record that newest date came from. */
  source: DataTypeKey;
};

/** The workspace's date: the newest across kinds, or null with no data. */
export function newestDataThrough(
  byType: DataThroughByType,
): DataThrough | null {
  let newest: DataThrough | null = null;
  for (const [source, at] of Object.entries(byType) as [
    DataTypeKey,
    Date | null,
  ][]) {
    if (at && (!newest || at > newest.at)) newest = { at, source };
  }
  return newest;
}

/**
 * A record dated in the future (an expected delivery next week) doesn't
 * make the data current, so dates are capped at now.
 */
export function capAtNow(date: Date | null, now: Date): Date | null {
  if (!date) return null;
  return date > now ? now : date;
}

/** Whole calendar days from `at` to `now` in the organization's zone. */
export function ageInDays(now: Date, at: Date, timeZone: string): number {
  const days =
    (startOfDayInZone(now, timeZone).getTime() -
      startOfDayInZone(at, timeZone).getTime()) /
    (24 * 60 * 60 * 1000);
  return Math.max(0, Math.round(days));
}

export function isStale(now: Date, at: Date, timeZone: string): boolean {
  return ageInDays(now, at, timeZone) > STALE_AFTER_DAYS;
}

/** "today, 06:58" or "Sun 13 Sept". */
export function formatThrough(now: Date, at: Date, timeZone: string): string {
  return formatWhen(now, at, timeZone);
}

/** "1 day old", "95 days old". */
export function formatAge(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'} old`;
}

export type FreshnessLine = {
  /** "Data through Sun 13 Sept, 95 days old" */
  text: string;
  /** True when it should be shown as a warning. */
  stale: boolean;
  /** Longer explanation for a hover or tap. */
  detail: string;
};

/**
 * The top bar's line. `warnWhenStale` is off for a sample workspace, which
 * already carries a sample-data band: it still shows the date, but not a
 * second amber warning.
 */
export function freshnessLine({
  now,
  through,
  lastImportAt,
  timeZone,
  sourceNoun,
  warnWhenStale,
}: {
  now: Date;
  through: DataThrough | null;
  lastImportAt: Date | null;
  timeZone: string;
  /** "delivery" — the kind of record the newest date came from. */
  sourceNoun: string | null;
  warnWhenStale: boolean;
}): FreshnessLine {
  const imported = lastImportAt
    ? `Last import: ${formatWhen(now, lastImportAt, timeZone)}.`
    : 'No file imported yet.';
  if (!through) {
    return { text: 'No data yet', stale: false, detail: imported };
  }
  const date = formatThrough(now, through.at, timeZone);
  const stale = isStale(now, through.at, timeZone);
  const age = formatAge(ageInDays(now, through.at, timeZone));
  const showAge = stale && warnWhenStale;
  return {
    text: showAge ? `Data through ${date}, ${age}` : `Data through ${date}`,
    stale: showAge,
    detail: `Newest record: ${sourceNoun ? `a ${sourceNoun}` : 'a record'} on ${date}. ${imported}`,
  };
}

/**
 * One kind of record's line on Data and Ask: "Through today, 06:58",
 * "Through Sun 13 Sept · 95 days old", or for a stock count "Stock as of
 * Sun 6 Sept". The age is added only once it's out of date.
 */
export function describeSourceThrough(
  now: Date,
  at: Date,
  timeZone: string,
  snapshot = false,
): string {
  const date = formatThrough(now, at, timeZone);
  const base = snapshot ? `Stock as of ${date}` : `Through ${date}`;
  return isStale(now, at, timeZone)
    ? `${base} · ${formatAge(ageInDays(now, at, timeZone))}`
    : base;
}
