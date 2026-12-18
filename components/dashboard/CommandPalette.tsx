'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import type { IssueSeverity } from '@prisma/client';

import {
  AlertCircle,
  Building2,
  Clock,
  CloudUpload,
  Database,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  UserAdd,
  type AppIcon,
} from '@/components/ui/icons';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { readRecentIssues, type RecentIssue } from '@/lib/recent-issues';

/** Opens the search dialog from any button, e.g. the phone top bar's. */
export const OPEN_SEARCH_EVENT = 'opslens:open-search';
const MIN_SEARCH_LENGTH = 2;

// The sidebar's own names (NavSidebar), so a page is called the same thing
// everywhere.
const PAGES: { label: string; href: string; icon: AppIcon }[] = [
  { label: 'Morning Brief', href: '/overview', icon: LayoutDashboard },
  { label: 'Issues', href: '/issues', icon: AlertCircle },
  { label: 'Timeline', href: '/timeline', icon: Clock },
  { label: 'Ask', href: '/assistant', icon: MessageSquare },
  { label: 'Departments', href: '/departments', icon: Building2 },
  { label: 'Reports', href: '/reports', icon: FileText },
  { label: 'Simulator', href: '/simulator', icon: SlidersHorizontal },
  { label: 'Data', href: '/data', icon: Database },
  { label: 'Settings', href: '/settings', icon: Settings },
];

type IssueResult = {
  id: string;
  title: string;
  severity: IssueSeverity;
  closed: boolean;
  matchedIn: string | null;
  snippet: string | null;
};

const groupClass =
  'px-(--space-2) pt-(--space-2) pb-(--space-1) [&_[cmdk-group-heading]]:px-(--space-2) [&_[cmdk-group-heading]]:pb-(--space-1) [&_[cmdk-group-heading]]:text-(--color-text-tertiary) [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:[font:var(--font-mono-caption)]';
const itemClass =
  'flex cursor-pointer items-start gap-(--space-2-5) rounded-(--radius-md) px-(--space-2) py-(--space-2) text-(--color-text-primary) [font:var(--font-label-md)] data-[selected=true]:bg-(--color-brand-tint-medium)';

function Tag({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-(--radius-full) border border-(--color-border-subtle) px-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)]">
      {children}
    </span>
  );
}

function IssueRow({ issue }: { issue: RecentIssue | IssueResult }) {
  const match = 'snippet' in issue ? issue : null;
  return (
    <>
      <SeverityBadge
        severity={issue.severity}
        variant="icon"
        className="mt-(--space-0-5)"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-(--space-0-5)">
        <span className="truncate">{issue.title}</span>
        {match?.snippet && (
          <span className="line-clamp-2 text-(--color-text-secondary) [font:var(--font-caption)]">
            {match.matchedIn}: “{match.snippet}”
          </span>
        )}
      </span>
      <Tag>{issue.closed ? 'Closed' : 'Open'}</Tag>
    </>
  );
}

/**
 * Search (UX audit item 8, Figma 348:476 / 348:681). Before typing: the
 * issues you opened last, a few actions, then the pages. Once you type:
 * issues whose words match, searched on the server and saying where each
 * matched; pages and actions by name; and always "Ask OpsLens", which fills
 * in Ask without sending. Mounted once in DashboardShell; ⌘K / Ctrl+K or any
 * SearchButton opens it.
 */
export function CommandPalette({
  organizationId,
  canUpload,
  canInvite,
}: {
  organizationId: string;
  canUpload: boolean;
  canInvite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<RecentIssue[]>([]);
  // The highlighted row, so it can move to the best match when results land.
  const [selected, setSelected] = useState('');
  const [results, setResults] = useState<{
    query: string;
    issues: IssueResult[] | null;
  }>({ query: '', issues: [] });

  const openRef = useRef(false);
  // Every way in or out goes through here: Recent is read fresh on open,
  // and the query is cleared on close.
  const change = useCallback(
    (next: boolean) => {
      openRef.current = next;
      if (next) setRecent(readRecentIssues(organizationId));
      else setQuery('');
      setOpen(next);
    },
    [organizationId],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        change(!openRef.current);
      }
    }
    function onOpen() {
      change(true);
    }
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, [change]);

  const q = query.trim();
  useEffect(() => {
    if (q.length < MIN_SEARCH_LENGTH) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setResults({ query: q, issues: null });
      fetch(`/api/issues/search?q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : { issues: [] }))
        .then((data: { issues?: IssueResult[] }) => {
          const found = data.issues ?? [];
          setResults({ query: q, issues: found });
          if (found[0]) setSelected(`issue-${found[0].id}`);
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults({ query: q, issues: [] });
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  function go(href: string) {
    change(false);
    router.push(href);
  }

  const actions = [
    canUpload && {
      label: 'Upload a file',
      href: '/data/new',
      icon: CloudUpload,
    },
    { label: 'Ask a question', href: '/assistant', icon: Sparkles },
    canInvite && {
      label: 'Invite a teammate',
      href: '/settings/members',
      icon: UserAdd,
    },
  ].filter((a): a is { label: string; href: string; icon: AppIcon } =>
    Boolean(a),
  );

  const matches = (label: string) =>
    !q || label.toLowerCase().includes(q.toLowerCase());
  const shownPages = PAGES.filter((p) => matches(p.label));
  const shownActions = actions.filter((a) => matches(a.label));
  const searching = q.length >= MIN_SEARCH_LENGTH;
  const issues = searching && results.query === q ? results.issues : null;

  return (
    <Command.Dialog
      open={open}
      onOpenChange={change}
      label="Search"
      shouldFilter={false}
      value={selected}
      onValueChange={setSelected}
      overlayClassName="fixed inset-0 z-50 bg-(--color-overlay)"
      contentClassName="fixed inset-0 z-50 flex flex-col overflow-hidden bg-(--color-surface-elevated) md:inset-auto md:top-[15vh] md:left-1/2 md:max-h-[70vh] md:w-full md:max-w-xl md:-translate-x-1/2 md:rounded-(--radius-lg) md:border md:border-(--color-border-strong) md:shadow-lg"
    >
      <div className="flex items-center gap-(--space-2-5) border-b border-(--color-border-subtle) px-(--space-4) py-(--space-3)">
        <Search
          size={16}
          aria-hidden="true"
          className="shrink-0 text-(--color-text-tertiary)"
        />
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Search issues, or jump to a page…"
          className="w-full bg-transparent text-(--color-text-primary) [font:var(--font-body)] placeholder:text-(--color-text-tertiary) focus:outline-none"
        />
        <button
          type="button"
          onClick={() => change(false)}
          className="shrink-0 rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none md:hidden"
        >
          Cancel
        </button>
      </div>

      <Command.List className="min-h-0 flex-1 overflow-y-auto pb-(--space-2)">
        {!q && recent.length > 0 && (
          <Command.Group heading="Recent" className={groupClass}>
            {recent.map((issue) => (
              <Command.Item
                key={issue.id}
                value={`recent-${issue.id}`}
                onSelect={() => go(`/issues/${issue.id}`)}
                className={itemClass}
              >
                <IssueRow issue={issue} />
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {searching && (
          <Command.Group
            heading={issues ? `Issues · ${issues.length}` : 'Issues'}
            className={groupClass}
          >
            {issues === null ? (
              <p className="px-(--space-2) py-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)]">
                Searching…
              </p>
            ) : issues.length === 0 ? (
              <p className="px-(--space-2) py-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)]">
                No issue mentions “{q}”.
              </p>
            ) : (
              issues.map((issue) => (
                <Command.Item
                  key={issue.id}
                  value={`issue-${issue.id}`}
                  onSelect={() => go(`/issues/${issue.id}`)}
                  className={itemClass}
                >
                  <IssueRow issue={issue} />
                </Command.Item>
              ))
            )}
          </Command.Group>
        )}

        {shownActions.length > 0 && (
          <Command.Group heading="Actions" className={groupClass}>
            {shownActions.map(({ label, href, icon: Icon }) => (
              <Command.Item
                key={label}
                value={`action-${label}`}
                onSelect={() => go(href)}
                className={itemClass}
              >
                <Icon
                  size={16}
                  aria-hidden="true"
                  className="mt-(--space-0-5) shrink-0 text-(--color-text-tertiary)"
                />
                {label}
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {shownPages.length > 0 && (
          <Command.Group heading="Pages" className={groupClass}>
            {shownPages.map(({ label, href, icon: Icon }) => (
              <Command.Item
                key={href}
                value={`page-${href}`}
                onSelect={() => go(href)}
                className={itemClass}
              >
                <Icon
                  size={16}
                  aria-hidden="true"
                  className="mt-(--space-0-5) shrink-0 text-(--color-text-tertiary)"
                />
                {label}
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {q && (
          <Command.Group heading="Ask OpsLens" className={groupClass}>
            <Command.Item
              value="ask-opslens"
              onSelect={() =>
                go(`/assistant?seed=${encodeURIComponent(q.slice(0, 1000))}`)
              }
              className={itemClass}
            >
              <Sparkles
                size={16}
                aria-hidden="true"
                className="mt-(--space-0-5) shrink-0 text-(--color-brand-accent)"
              />
              <span className="flex min-w-0 flex-col gap-(--space-0-5)">
                <span className="truncate">Ask “{q}”</span>
                <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
                  Opens Ask with this filled in. Nothing is sent until you press
                  Ask.
                </span>
              </span>
            </Command.Item>
          </Command.Group>
        )}
      </Command.List>

      <div
        aria-hidden="true"
        className="hidden gap-(--space-4) border-t border-(--color-border-subtle) px-(--space-4) py-(--space-2) text-(--color-text-tertiary) [font:var(--font-mono-caption)] md:flex"
      >
        <span>↑ ↓ move</span>
        <span>↵ open</span>
        <span>esc close</span>
      </div>
    </Command.Dialog>
  );
}

/**
 * Opens search. 'field' is the top bar's search box with its ⌘K hint;
 * 'icon' is the phone top bar's button beside the bell.
 */
export function SearchButton({ variant }: { variant: 'field' | 'icon' }) {
  const open = () => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={open}
        aria-label="Search"
        className="flex size-(--space-10) items-center justify-center rounded-(--radius-md) text-(--color-text-secondary) hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
      >
        <Search size={20} aria-hidden="true" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={open}
      className="flex h-(--space-9) w-(--space-60) items-center gap-(--space-2) rounded-(--radius-md) border border-(--color-border-control) pr-(--space-2) pl-(--space-3) text-(--color-text-tertiary) [font:var(--font-label-md)] hover:text-(--color-text-secondary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
    >
      <Search size={16} aria-hidden="true" />
      Search
      <kbd className="ml-auto text-(--color-text-tertiary) [font:var(--font-mono-caption)]">
        ⌘K
      </kbd>
    </button>
  );
}
