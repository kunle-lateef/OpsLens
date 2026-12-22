'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
  AlertCircle,
  Building2,
  Clock,
  DashboardSquare,
  Database01,
  FileText,
  FilterHorizontal,
  MessageSquare,
  Settings,
  type AppIcon,
} from '@/components/ui/icons';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';

export type NavItem = {
  label: string;
  href: string;
  icon: AppIcon;
  isEnabled: boolean;
  showsOpenIssueCount?: boolean;
};

type NavGroup = { label: string | null; items: NavItem[] };

type NavSidebarProps = {
  openIssueCount: number;
  className?: string;
};

// Grouped by what the person is doing (Figma App/Sidebar, "Grouped sidebar"
// direction): today's work first, then investigating, planning, and
// workspace admin.
const NAV_GROUPS: NavGroup[] = [
  {
    label: null,
    items: [
      {
        label: 'Morning Brief',
        href: '/overview',
        icon: DashboardSquare,
        isEnabled: true,
      },
      {
        label: 'Issues',
        href: '/issues',
        icon: AlertCircle,
        isEnabled: true,
        showsOpenIssueCount: true,
      },
    ],
  },
  {
    label: 'Investigate',
    items: [
      { label: 'Timeline', href: '/timeline', icon: Clock, isEnabled: true },
      {
        label: 'Ask',
        href: '/assistant',
        icon: MessageSquare,
        isEnabled: true,
      },
      {
        label: 'Departments',
        href: '/departments',
        icon: Building2,
        isEnabled: true,
      },
    ],
  },
  {
    label: 'Plan',
    items: [
      { label: 'Reports', href: '/reports', icon: FileText, isEnabled: true },
      {
        label: 'Simulator',
        href: '/simulator',
        icon: FilterHorizontal,
        isEnabled: true,
      },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { label: 'Data', href: '/data', icon: Database01, isEnabled: true },
      {
        label: 'Settings',
        href: '/settings',
        icon: Settings,
        isEnabled: true,
      },
    ],
  },
];

/** Every page the sidebar links to — the mobile tab bar and More sheet reuse it. */
export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap(
  (group) => group.items,
).filter((item) => item.isEnabled);

const ITEM_CLASSES =
  'flex min-h-(--space-11) items-center gap-(--space-2-5) rounded-(--radius-md) px-(--space-2-5) py-(--space-2) [font:var(--font-label-md)] md:min-h-0';

export function NavSidebar({ openIssueCount, className }: NavSidebarProps) {
  const pathname = usePathname();

  return (
    <TooltipProvider delayDuration={300}>
      <nav
        aria-label="Primary"
        className={cn(
          'flex flex-1 flex-col gap-(--space-5) overflow-y-auto',
          className,
        )}
      >
        {NAV_GROUPS.map((group, index) => (
          <div
            key={group.label ?? index}
            className="flex flex-col gap-(--space-0-5)"
          >
            {group.label && (
              <p className="px-(--space-3) pb-(--space-1-5) text-(--color-text-tertiary) [font:var(--font-mono-caption)]">
                {group.label}
              </p>
            )}
            {group.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                isActive={
                  pathname === item.href || pathname.startsWith(`${item.href}/`)
                }
                count={item.showsOpenIssueCount ? openIssueCount : undefined}
              />
            ))}
          </div>
        ))}
      </nav>
    </TooltipProvider>
  );
}

function NavLink({
  item,
  isActive,
  count,
}: {
  item: NavItem;
  isActive: boolean;
  count?: number;
}) {
  const Icon = item.icon;

  if (!item.isEnabled) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            aria-disabled="true"
            className={cn(
              ITEM_CLASSES,
              'text-(--color-disabled) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
            )}
          >
            <Icon size={18} aria-hidden="true" />
            {item.label}
          </span>
        </TooltipTrigger>
        <TooltipContent side="right">Coming soon</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Link
      href={item.href}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        ITEM_CLASSES,
        'text-(--color-text-secondary) transition-colors duration-150 hover:bg-(--color-surface-elevated) hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none motion-reduce:transition-none',
        isActive &&
          'bg-(--color-brand-tint-medium) text-(--color-text-primary) hover:bg-(--color-brand-tint-medium)',
      )}
    >
      <Icon
        size={18}
        aria-hidden="true"
        className={cn(
          'shrink-0',
          isActive
            ? 'text-(--color-brand-accent)'
            : 'text-(--color-text-tertiary)',
        )}
      />
      <span className="flex-1">{item.label}</span>
      {count !== undefined && count > 0 && (
        <span className="text-(--color-text-tertiary) tabular-nums! [font:var(--font-figure-caption)]">
          {count}
          <span className="sr-only"> open</span>
        </span>
      )}
    </Link>
  );
}
