// The date window behind the Morning Brief's late-deliveries figure, aligned
// to calendar days in the organization's time zone so the label ("10–16
// Dec") names exactly the days that were counted. Pure functions, no
// database access, so they're unit-tested in lib/brief-window.test.ts.

const DAY_MS = 24 * 60 * 60 * 1000;
const HALF_DAY_MS = DAY_MS / 2;
const WEEK_DAYS = 7;

export type BriefWindow = {
  /** Inclusive. Midnight in the organization's time zone. */
  start: Date;
  /** Exclusive. */
  end: Date;
  /** True for the default "last 7 days, up to now" window. */
  isCurrent: boolean;
};

type DayParts = { year: number; month: number; day: number };

function dayParts(date: Date, timeZone: string): DayParts {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

/** How far the zone's wall clock is ahead of UTC at this instant, in ms. */
function zoneOffset(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  const wallClock = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return wallClock - Math.floor(date.getTime() / 1000) * 1000;
}

/** Midnight at the start of `date`'s calendar day in `timeZone`. */
export function startOfDayInZone(date: Date, timeZone: string): Date {
  const { year, month, day } = dayParts(date, timeZone);
  const utcMidnight = Date.UTC(year, month - 1, day);
  // Two passes so a day that starts or ends a daylight-saving change still
  // lands on the zone's real midnight.
  let guess = utcMidnight - zoneOffset(new Date(utcMidnight), timeZone);
  guess = utcMidnight - zoneOffset(new Date(guess), timeZone);
  return new Date(guess);
}

/** Midnight `days` calendar days before (or after, if negative) `dayStart`. */
function shiftDays(dayStart: Date, days: number, timeZone: string): Date {
  // Land mid-day first so a 23- or 25-hour day can't push into the next one.
  return startOfDayInZone(
    new Date(dayStart.getTime() - days * DAY_MS + HALF_DAY_MS),
    timeZone,
  );
}

/** The last 7 calendar days, today included, up to now. */
export function currentWindow(now: Date, timeZone: string): BriefWindow {
  const today = startOfDayInZone(now, timeZone);
  return {
    start: shiftDays(today, WEEK_DAYS - 1, timeZone),
    end: now,
    isCurrent: true,
  };
}

/** The 7 calendar days ending with the day `lastDay` falls on. */
export function weekEndingOn(lastDay: Date, timeZone: string): BriefWindow {
  const end = shiftDays(startOfDayInZone(lastDay, timeZone), -1, timeZone);
  return {
    start: shiftDays(end, WEEK_DAYS, timeZone),
    end,
    isCurrent: false,
  };
}

/** The last full Monday-to-Sunday week before the day `now` falls on. */
export function lastFinishedWeek(now: Date, timeZone: string): BriefWindow {
  const { year, month, day } = dayParts(now, timeZone);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const monday = shiftDays(
    startOfDayInZone(now, timeZone),
    (weekday + 6) % WEEK_DAYS,
    timeZone,
  );
  return {
    start: shiftDays(monday, WEEK_DAYS, timeZone),
    end: monday,
    isCurrent: false,
  };
}

/** The 7 days just before `window`, for the "last week" comparison. */
export function previousWindow(
  window: { start: Date; end: Date },
  timeZone: string,
): { start: Date; end: Date } {
  return {
    start: shiftDays(window.start, WEEK_DAYS, timeZone),
    end: window.start,
  };
}

/** "10–16 Dec", or "28 Nov – 4 Dec" when the window spans two months. */
export function formatWindowRange(
  window: { start: Date; end: Date },
  timeZone: string,
): string {
  const lastDay = new Date(window.end.getTime() - 1);
  const first = dayParts(window.start, timeZone);
  const last = dayParts(lastDay, timeZone);
  const month = (date: Date) =>
    new Intl.DateTimeFormat('en-GB', { timeZone, month: 'short' }).format(date);
  if (first.month === last.month && first.year === last.year) {
    return `${first.day}–${last.day} ${month(lastDay)}`;
  }
  return `${first.day} ${month(window.start)} – ${last.day} ${month(lastDay)}`;
}

/** The `?week=` value for a window: its last day, as YYYY-MM-DD. */
export function weekParam(window: BriefWindow, timeZone: string): string {
  const { year, month, day } = dayParts(
    new Date(window.end.getTime() - 1),
    timeZone,
  );
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Reads a `?week=YYYY-MM-DD` value. Returns the window ending that day, or
 * null when the value is missing, malformed, or not before today — a week
 * still in progress is the current window, not an earlier one.
 */
export function parseWeekParam(
  value: string | undefined,
  now: Date,
  timeZone: string,
): BriefWindow | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  // Noon UTC falls inside that calendar day in every zone within ±12h.
  const noon = new Date(Date.UTC(year, month - 1, day, 12));
  const parts = dayParts(noon, timeZone);
  if (parts.year !== year || parts.month !== month || parts.day !== day) {
    return null;
  }
  const window = weekEndingOn(noon, timeZone);
  if (window.end.getTime() > startOfDayInZone(now, timeZone).getTime()) {
    return null;
  }
  return window;
}
