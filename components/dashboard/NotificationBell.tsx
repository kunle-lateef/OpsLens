'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { Notification } from '@prisma/client';

import { markAllNotificationsRead } from '@/app/(dashboard)/notifications/actions';
import { Button } from '@/components/ui/Button';
import { Bell } from '@/components/ui/icons';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/Popover';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { cn } from '@/lib/cn';
import {
  combineNotifications,
  groupNotifications,
  newRowCount,
  type NotificationRow,
} from '@/lib/notification-format';

type NotificationBellProps = {
  notifications: Notification[];
  unreadCount: number;
  timeZone: string;
};

// Notifications popover (Figma 307:15). Server-fetched data in; this
// component only handles open/close and mark-read, never querying itself.
// Read state is shared across the workspace (db-migration-runner/SKILL.md's
// Notification section), and the footer says so. The design's link to
// notification settings is left out until those settings exist.
export function NotificationBell({
  notifications,
  unreadCount,
  timeZone,
}: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  // One row per issue per day (UX audit n1); "N new" counts those rows.
  const rows = combineNotifications(notifications, timeZone);
  const groups = groupNotifications(rows, new Date(), timeZone);
  const newCount = newRowCount(rows, notifications, unreadCount);

  function handleMarkAllRead() {
    startTransition(async () => {
      await markAllNotificationsRead();
      router.refresh();
    });
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-(--space-9) w-(--space-9) px-0"
          aria-label={
            newCount > 0
              ? `Notifications (${newCount} unread)`
              : 'Notifications'
          }
        >
          <span className="relative inline-flex">
            <Bell size={18} aria-hidden="true" />
            {newCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 size-(--space-2) rounded-(--radius-full) border border-(--color-surface-base) bg-(--color-critical)"
              />
            )}
          </span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        aria-label="Notifications"
        className="w-[min(25rem,calc(100vw-2rem))] overflow-hidden rounded-(--radius-lg)"
      >
        <div className="flex items-center gap-(--space-2) border-b border-(--color-border-subtle) px-(--space-4) py-(--space-3)">
          <h2 className="text-(--color-text-primary) [font:var(--font-h3)]">
            Notifications
          </h2>
          {newCount > 0 && (
            <span className="text-(--color-brand-accent) [font:var(--font-caption)]">
              {newCount} new
            </span>
          )}
          {newCount > 0 && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleMarkAllRead}
              className="ml-auto rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-50"
            >
              Mark all read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="px-(--space-4) py-(--space-5) text-(--color-text-secondary) [font:var(--font-body)]">
            Nothing yet. You’ll see new Critical and High issues here, and
            suggested next steps waiting for a decision.
          </p>
        ) : (
          <div className="max-h-[min(30rem,70vh)] overflow-y-auto">
            {groups.map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h3 className="px-(--space-4) pt-(--space-3) pb-(--space-1-5) text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
                  {group.label}
                </h3>
                <ul>
                  {group.items.map(({ item, time }) => (
                    <NotificationItem
                      key={item.latest.id}
                      row={item}
                      time={time}
                      onNavigate={() => setIsOpen(false)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        <div className="flex justify-end border-t border-(--color-border-subtle) px-(--space-4) py-(--space-3)">
          <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            Read state is shared with your team
          </span>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function NotificationItem({
  row,
  time,
  onNavigate,
}: {
  row: NotificationRow<Notification>;
  time: string;
  onNavigate: () => void;
}) {
  const { latest: notification, title, detail, unread: isUnread } = row;

  const body = (
    <div
      className={cn(
        'flex gap-(--space-3) px-(--space-4) py-(--space-3)',
        isUnread && 'bg-(--color-brand-tint-subtle)',
        notification.linkUrl && 'hover:bg-(--color-surface-base)',
      )}
    >
      <span className="pt-(--space-0-5)">
        <SeverityBadge severity={notification.severity} variant="icon" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-(--space-0-5)">
        <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
          {title}
        </span>
        {detail && (
          <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
            {detail}
          </span>
        )}
        <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          {notification.severity} · {time}
        </span>
      </div>
      {isUnread && (
        <span className="mt-(--space-2) size-(--space-2) shrink-0 rounded-(--radius-full) bg-(--color-brand-accent)">
          <span className="sr-only">Unread</span>
        </span>
      )}
    </div>
  );

  return (
    <li>
      {notification.linkUrl ? (
        <Link
          href={notification.linkUrl}
          onClick={onNavigate}
          className="block focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none focus-visible:ring-inset"
        >
          {body}
        </Link>
      ) : (
        body
      )}
    </li>
  );
}
