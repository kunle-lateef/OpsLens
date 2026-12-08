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
  const detail = /^New \w+ issue$/.test(kind) ? 'New issue detected' : kind;
  return { title: subject, detail };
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
