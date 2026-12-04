import {
  DEPARTMENTS,
  departmentForInsightType,
  type Department,
} from '@/lib/issues-feed';

// Pure logic for Timeline (Figma "Timeline — Desktop", 71:1265): reading
// the URL, the day-by-day counts, the plain sentence for each event, and
// grouping events that share a real order or customer. No database
// access, so all of it is unit-tested.

export const TIMELINE_PERIODS = ['today', '7d', '30d'] as const;
export type TimelinePeriod = (typeof TIMELINE_PERIODS)[number];
export const PERIOD_LABEL: Record<TimelinePeriod, string> = {
  today: 'Today',
  '7d': '7 days',
  '30d': '30 days',
};
export const PERIOD_DAYS: Record<TimelinePeriod, number> = {
  today: 1,
  '7d': 7,
  '30d': 30,
};

export const SEVERITY_FLOORS = ['all', 'medium', 'high'] as const;
export type SeverityFloor = (typeof SEVERITY_FLOORS)[number];
export const SEVERITY_FLOOR_LABEL: Record<SeverityFloor, string> = {
  all: 'All severities',
  medium: 'Medium and above',
  high: 'High and above',
};

export type TimelineDepartment = Lowercase<Department>;
const DEPARTMENT_KEYS = DEPARTMENTS.map(
  (d) => d.toLowerCase() as TimelineDepartment,
);

export type TimelineQuery = {
  period: TimelinePeriod;
  department: TimelineDepartment | null;
  severity: SeverityFloor;
  grouped: boolean;
  /**
   * The last day shown, as "2026-08-16"; null means today. Lets someone
   * whose latest import is old still see that period.
   */
  end: string | null;
};

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function pick<T extends string>(
  allowed: readonly T[],
  value: string | undefined,
): T | undefined {
  return allowed.find((option) => option === value);
}

function validDayKey(value: string | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return date.toISOString().slice(0, 10) === value ? value : null;
}

/** Unknown or missing values fall back to the defaults, never an error. */
export function parseTimelineQuery(params: Params): TimelineQuery {
  return {
    period: pick(TIMELINE_PERIODS, first(params.period)) ?? '7d',
    department: pick(DEPARTMENT_KEYS, first(params.dept)) ?? null,
    severity: pick(SEVERITY_FLOORS, first(params.severity)) ?? 'all',
    grouped: first(params.group) !== 'off',
    end: validDayKey(first(params.end)),
  };
}

/** A link that changes some choices and keeps the rest; defaults are left out. */
export function timelineHref(
  current: TimelineQuery,
  changes: Partial<TimelineQuery>,
): string {
  const next = { ...current, ...changes };
  const params = new URLSearchParams();
  if (next.period !== '7d') params.set('period', next.period);
  if (next.department) params.set('dept', next.department);
  if (next.severity !== 'all') params.set('severity', next.severity);
  if (!next.grouped) params.set('group', 'off');
  if (next.end) params.set('end', next.end);
  const query = params.toString();
  return query ? `/timeline?${query}` : '/timeline';
}

const SEVERITY_RANK: Record<string, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

export function meetsSeverity(
  severity: string | null,
  floor: SeverityFloor,
): boolean {
  if (floor === 'all') return true;
  const rank = SEVERITY_RANK[severity ?? ''] ?? 0;
  return rank >= (floor === 'high' ? 3 : 2);
}

export function inDepartment(
  type: string,
  department: TimelineDepartment | null,
): boolean {
  if (!department) return true;
  return departmentForInsightType(type)?.toLowerCase() === department;
}

// Building a formatter is slow; one per time zone is reused for every event.
const dayFormatters = new Map<string, Intl.DateTimeFormat>();

/** "2026-11-24" — the calendar day in the organization's time zone. */
export function dayKey(date: Date, timeZone: string): string {
  let formatter = dayFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dayFormatters.set(timeZone, formatter);
  }
  return formatter.format(date);
}

/** The last `count` calendar days, oldest first, ending today. */
export function recentDayKeys(
  now: Date,
  timeZone: string,
  count: number,
): string[] {
  return dayKeysEndingAt(dayKey(now, timeZone), count);
}

/** `count` calendar days, oldest first, ending on `endKey`. */
export function dayKeysEndingAt(endKey: string, count: number): string[] {
  const keys: string[] = [];
  // Step back in whole days from midday UTC of the end date, so daylight
  // saving shifts can never skip or repeat a calendar day.
  const [y, m, d] = endKey.split('-').map(Number);
  for (let back = count - 1; back >= 0; back--) {
    const date = new Date(Date.UTC(y, m - 1, d - back, 12));
    keys.push(date.toISOString().slice(0, 10));
  }
  return keys;
}

function keyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** "Wed 18" for the day strip. */
export function shortDayLabel(key: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
  })
    .format(keyToDate(key))
    .replace(',', '');
}

/** "Today", "Yesterday" or "Sun 22 Nov", plus the full date beside it. */
export function dayHeading(
  key: string,
  todayKey: string,
): { title: string; date: string } {
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(keyToDate(key))
    .replace(',', '');
  const yesterday = keyToDate(todayKey);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const title =
    key === todayKey
      ? 'Today'
      : key === yesterday.toISOString().slice(0, 10)
        ? 'Yesterday'
        : date;
  return { title, date };
}

export type TimelineEvent = {
  id: string;
  type: string;
  entityType: string;
  timestamp: Date;
  severity: string | null;
  groupKey: string | null;
  /** The real thing it's about: "Order #48213", "Brightmart". */
  label: string | null;
  /** The imported file it came from. */
  source: string | null;
};

type Sentence = {
  entityType: string;
  text: (label: string) => string;
  bare: string;
};

// Only types whose subject is certain get a sentence; anything else reads
// as its type plus the label, never a guessed verb.
const SENTENCES: Record<string, Sentence> = {
  DELIVERY_DELAYED: {
    entityType: 'Delivery',
    text: (l) => `${l} was delivered late`,
    bare: 'A delivery arrived late',
  },
  ORDER_CANCELLED: {
    entityType: 'Order',
    text: (l) => `${l} was cancelled`,
    bare: 'An order was cancelled',
  },
  INVOICE_OVERDUE: {
    entityType: 'Invoice',
    text: (l) => `An invoice to ${l} became overdue`,
    bare: 'An invoice became overdue',
  },
  COMPLAINT_CREATED: {
    entityType: 'Complaint',
    text: (l) => `${l} made a complaint`,
    bare: 'A customer made a complaint',
  },
  INVENTORY_LOW: {
    entityType: 'InventoryItem',
    text: (l) => `${l} ran low on stock`,
    bare: 'An item ran low on stock',
  },
  WAREHOUSE_BACKLOG: {
    entityType: 'Warehouse',
    text: (l) => `A backlog built up at ${l}`,
    bare: 'A warehouse backlog built up',
  },
};

function humanizeType(type: string): string {
  const words = type.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The plain sentence a row shows: "Order #48213 was delivered late". */
export function eventSentence(
  event: Pick<TimelineEvent, 'type' | 'entityType' | 'label'>,
): string {
  const sentence = SENTENCES[event.type];
  if (sentence && sentence.entityType === event.entityType) {
    return event.label ? sentence.text(event.label) : sentence.bare;
  }
  return event.label
    ? `${humanizeType(event.type)} — ${event.label}`
    : humanizeType(event.type);
}

export type SeverityMix = {
  critical: number;
  high: number;
  other: number;
  total: number;
};

export function severityMix(
  events: Pick<TimelineEvent, 'severity'>[],
): SeverityMix {
  const mix = { critical: 0, high: 0, other: 0, total: events.length };
  for (const event of events) {
    if (event.severity === 'Critical') mix.critical++;
    else if (event.severity === 'High') mix.high++;
    else mix.other++;
  }
  return mix;
}

export type TimelineItem =
  | { kind: 'event'; event: TimelineEvent }
  | { kind: 'group'; key: string; events: TimelineEvent[] };

export type TimelineDay = {
  key: string;
  events: TimelineEvent[];
  items: TimelineItem[];
};

/**
 * Days newest first, each with its items newest first. When grouping is
 * on, two or more events sharing a real groupKey (an order or customer
 * recorded at import, never a guess from timing) become one group, placed
 * on the day of its latest event.
 */
export function buildTimelineDays(
  events: TimelineEvent[],
  timeZone: string,
  grouped: boolean,
): TimelineDay[] {
  const groups = new Map<string, TimelineEvent[]>();
  if (grouped) {
    for (const event of events) {
      if (!event.groupKey) continue;
      groups.set(event.groupKey, [
        ...(groups.get(event.groupKey) ?? []),
        event,
      ]);
    }
  }

  const days = new Map<string, TimelineDay>();
  const dayFor = (key: string) => {
    let day = days.get(key);
    if (!day) {
      day = { key, events: [], items: [] };
      days.set(key, day);
    }
    return day;
  };
  const latest = (item: TimelineItem) =>
    item.kind === 'event'
      ? item.event.timestamp.getTime()
      : Math.max(...item.events.map((e) => e.timestamp.getTime()));

  for (const event of events)
    dayFor(dayKey(event.timestamp, timeZone)).events.push(event);

  const placed = new Set<string>();
  for (const event of events) {
    const group = event.groupKey ? groups.get(event.groupKey) : undefined;
    if (group && group.length >= 2) {
      if (placed.has(event.groupKey!)) continue;
      placed.add(event.groupKey!);
      const ordered = [...group].sort(
        (a, b) => a.timestamp.getTime() - b.timestamp.getTime(),
      );
      const last = ordered[ordered.length - 1];
      dayFor(dayKey(last.timestamp, timeZone)).items.push({
        kind: 'group',
        key: event.groupKey!,
        events: ordered,
      });
    } else {
      dayFor(dayKey(event.timestamp, timeZone)).items.push({
        kind: 'event',
        event,
      });
    }
  }

  for (const day of days.values())
    day.items.sort((a, b) => latest(b) - latest(a));
  return [...days.values()].sort((a, b) => (a.key < b.key ? 1 : -1));
}
