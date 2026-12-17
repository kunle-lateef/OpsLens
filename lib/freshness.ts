/**
 * Today's date for the top bar ("Tue 24 Nov"), in the workspace's
 * timezone. How current the data is comes after it, from
 * lib/data-through.ts's freshnessLine — read from the records' own dates,
 * not from when a file was last imported.
 */
export function formatToday(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${part('weekday')} ${part('day')} ${part('month')}`;
}
