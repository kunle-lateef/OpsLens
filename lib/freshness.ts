/**
 * The top bar's data-freshness line ("Tue 24 Nov · updated 07:00") — today's
 * date in the workspace's timezone, then when its data was last updated.
 *
 * `lastUpdatedAt` is the latest completed import's time, not "now": the line
 * exists so a reader can tell how old the numbers on the page are, so it must
 * never imply data is fresher than it is.
 */
export function formatFreshness(
  now: Date,
  lastUpdatedAt: Date | null,
  timeZone: string,
): string {
  const today = formatDay(now, timeZone);
  if (!lastUpdatedAt) return `${today} · no data yet`;

  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(lastUpdatedAt);

  const updatedDay = formatDay(lastUpdatedAt, timeZone);
  return updatedDay === today
    ? `${today} · updated ${time}`
    : `${today} · updated ${updatedDay}, ${time}`;
}

function formatDay(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${part('weekday')} ${part('day')} ${part('month')}`;
}
