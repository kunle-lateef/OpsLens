// How the notifications popover words and groups notifications. Client-safe
// and pure, so it's tested without rendering.

/**
 * Notifications are stored as one message — "New High issue: Stock-outs at
 * Ikeja DC" — so the popover leads with the subject and shows the kind of
 * event under it.
 */
export function splitNotificationMessage(message: string): {
  title: string;
  detail: string | null;
} {
  const match = /^([^:]{1,80}): ([\s\S]+)$/.exec(message);
  if (!match) return { title: message, detail: null };
  const [, kind, subject] = match;
  return {
    title: subject,
    detail:
      DETAIL_WORDS[kind] ?? (/^New \w+ issue$/.test(kind) ? NEW_ISSUE : kind),
  };
}

const NEW_ISSUE = 'New issue detected';

/** Stored wording → the app's own words (UX audit n1). */
const DETAIL_WORDS: Record<string, string> = {
  'Recommendation pending your review': 'Next step waiting for your decision',
};

type StoredNotification = {
  id: string;
  message: string;
  eventId: string | null;
  linkUrl: string | null;
  status: string;
  createdAt: Date;
};

export type NotificationRow<T extends StoredNotification> = {
  /** The newest notification in the row; its id, link and severity lead. */
  latest: T;
  title: string;
  /** What happened, newest first: "Next step waiting for your decision · New issue". */
  detail: string | null;
  createdAt: Date;
  /** Unread until every notification in it is read. */
  unread: boolean;
};

/**
 * One row per issue per day (UX audit n1): finding an issue and suggesting
 * its next steps write two notifications seconds apart, so notifications
 * that share an eventId on the same day in the workspace's time zone show as
 * one row. Input and output newest first. Only how they're shown changes —
 * each stored notification keeps its own read state.
 */
export function combineNotifications<T extends StoredNotification>(
  notifications: T[],
  timeZone: string,
): NotificationRow<T>[] {
  const rows: (NotificationRow<T> & { parts: T[] })[] = [];
  const byKey = new Map<string, (typeof rows)[number]>();
  for (const item of notifications) {
    const key = item.eventId
      ? `${item.eventId}|${dayKey(item.createdAt, timeZone)}`
      : item.id;
    const row = byKey.get(key);
    if (row) row.parts.push(item);
    else {
      const created = { latest: item, parts: [item] } as (typeof rows)[number];
      byKey.set(key, created);
      rows.push(created);
    }
  }
  return rows.map(({ latest, parts }) => {
    const split = parts.map((part) => splitNotificationMessage(part.message));
    const details = [
      ...new Set(
        split
          .map((part) => part.detail)
          .filter((detail): detail is string => detail !== null)
          .map((detail) =>
            parts.length > 1 && detail === NEW_ISSUE ? 'New issue' : detail,
          ),
      ),
    ];
    return {
      latest,
      title: split[0].title,
      detail: details.length > 0 ? details.join(' · ') : null,
      createdAt: latest.createdAt,
      unread: parts.some((part) => part.status !== 'Read'),
    };
  });
}

/**
 * "N new" counts rows as shown. Unread notifications older than the loaded
 * list can't be combined, so they count one each.
 */
export function newRowCount<T extends StoredNotification>(
  rows: NotificationRow<T>[],
  loaded: T[],
  unreadTotal: number,
): number {
  const unreadLoaded = loaded.filter((n) => n.status !== 'Read').length;
  return (
    rows.filter((row) => row.unread).length +
    Math.max(0, unreadTotal - unreadLoaded)
  );
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export type NotificationGroup<T> = {
  label: string;
  items: { item: T; time: string }[];
};

/**
 * Newest-first notifications grouped into Today, Yesterday and earlier days
 * in the workspace's time zone, each with a short time: "06:52" today,
 * "Mon 18:10" before that.
 */
export function groupNotifications<T extends { createdAt: Date }>(
  notifications: T[],
  now: Date,
  timeZone: string,
): NotificationGroup<T>[] {
  const today = dayKey(now, timeZone);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000), timeZone);
  const clock = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
  const weekday = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone,
  });
  const longDay = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    timeZone,
  });

  const groups: NotificationGroup<T>[] = [];
  const byKey = new Map<string, NotificationGroup<T>>();
  for (const item of notifications) {
    const key = dayKey(item.createdAt, timeZone);
    let group = byKey.get(key);
    if (!group) {
      group = {
        label:
          key === today
            ? 'Today'
            : key === yesterday
              ? 'Yesterday'
              : longDay.format(item.createdAt),
        items: [],
      };
      byKey.set(key, group);
      groups.push(group);
    }
    const time = clock.format(item.createdAt);
    group.items.push({
      item,
      time: key === today ? time : `${weekday.format(item.createdAt)} ${time}`,
    });
  }
  return groups;
}
