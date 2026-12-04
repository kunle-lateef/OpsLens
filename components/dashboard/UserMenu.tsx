'use client';

import { signOut } from 'next-auth/react';

import { LogOut, MoreHorizontal } from '@/components/ui/icons';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/Popover';
import { ThemeToggle } from '@/components/dashboard/ThemeToggle';
import { cn } from '@/lib/cn';

type UserMenuProps = {
  userName: string;
  className?: string;
};

const MENU_ROW_CLASSES =
  'flex min-h-(--space-10) items-center gap-(--space-2-5) rounded-(--radius-sm) px-(--space-2-5) text-left text-(--color-text-primary) [font:var(--font-label-md)] hover:bg-(--color-surface-base) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

// The signed-in person at the foot of the sidebar (Figma App/Sidebar "User").
// The redesign's top bar has no theme toggle, so the theme switch and
// sign-out live behind this row's "more" button instead. The menu is anchored
// to the whole row rather than the small button, so it lines up with the
// sidebar instead of overflowing the window's left edge.
export function UserMenu({ userName, className }: UserMenuProps) {
  return (
    <Popover>
      <PopoverAnchor asChild>
        <div
          className={cn(
            'flex items-center gap-(--space-2-5) px-(--space-2) py-(--space-1-5)',
            className,
          )}
        >
          <span
            title={userName}
            className="min-w-0 flex-1 truncate text-(--color-text-primary) [font:var(--font-label-md)]"
          >
            {userName}
          </span>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="flex size-(--space-9) items-center justify-center rounded-(--radius-md) text-(--color-text-secondary) hover:bg-(--color-surface-elevated) hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
            >
              <MoreHorizontal size={16} aria-hidden="true" />
            </button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="start"
        aria-label="Account"
        className="flex w-(--radix-popover-trigger-width) flex-col p-(--space-1)"
      >
        <ThemeToggle variant="menu" />
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: '/' })}
          className={MENU_ROW_CLASSES}
        >
          <LogOut size={16} aria-hidden="true" />
          Sign out
        </button>
      </PopoverContent>
    </Popover>
  );
}
