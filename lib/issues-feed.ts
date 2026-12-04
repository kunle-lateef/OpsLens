import type {
  ConfidenceLevel,
  IssueSeverity,
  IssueStatus,
  Prisma,
} from '@prisma/client';

// Pure logic for the Issues page (Figma "Issues — Split view", 67:884):
// reading the URL, building links that keep the other choices, and the
// labels each row shows. No database access, so all of it is unit-tested.

export const DEPARTMENTS = [
  'Logistics',
  'Inventory',
  'Finance',
  'Customer',
] as const;
export type Department = (typeof DEPARTMENTS)[number];

// Insight.type uses the open OperationalEvent vocabulary (lib/types.ts).
// Supplier delays sit under Inventory, following the suggested answer to
// open decision #4 ("Which department owns supplier data"); change it here
// if that decision lands differently. A type not listed belongs to no
// department and only appears under the unfiltered views.
const DEPARTMENT_BY_INSIGHT_TYPE: Record<string, Department> = {
  DELIVERY_DELAYED: 'Logistics',
  WAREHOUSE_BACKLOG: 'Logistics',
  INVENTORY_LOW: 'Inventory',
  SUPPLIER_DELAY: 'Inventory',
  INVOICE_OVERDUE: 'Finance',
  PAYMENT_FAILED: 'Finance',
  COMPLAINT_CREATED: 'Customer',
  ORDER_CANCELLED: 'Customer',
};

export function departmentForInsightType(type: string): Department | null {
  return DEPARTMENT_BY_INSIGHT_TYPE[type] ?? null;
}

/** Every event and insight type that belongs to a department. */
export function typesForDepartment(department: Department): string[] {
  return Object.entries(DEPARTMENT_BY_INSIGHT_TYPE)
    .filter(([, d]) => d === department)
    .map(([type]) => type);
}

export const ISSUE_VIEWS = ['open', 'closed'] as const;
export type IssueView = (typeof ISSUE_VIEWS)[number];

export const QUICK_FILTERS = [
  'critical-high',
  'mine',
  'unassigned',
  'logistics',
  'inventory',
  'finance',
  'customer',
] as const;
export type QuickFilter = (typeof QUICK_FILTERS)[number];

export const QUICK_FILTER_LABEL: Record<QuickFilter, string> = {
  'critical-high': 'Critical & High',
  mine: 'Assigned to you',
  unassigned: 'Unassigned',
  logistics: 'Logistics',
  inventory: 'Inventory',
  finance: 'Finance',
  customer: 'Customer',
};

export const ISSUE_SORTS = ['priority', 'newest', 'impact'] as const;
export type IssueSort = (typeof ISSUE_SORTS)[number];

export const ISSUE_SORT_LABEL: Record<IssueSort, string> = {
  priority: 'Priority',
  newest: 'Newest',
  impact: 'Impact',
};

export type IssuesQuery = {
  view: IssueView;
  filter: QuickFilter | null;
  sort: IssueSort;
  /** The issue shown in the preview pane, if one was picked. */
  selected: string | null;
};

function pick<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
): T | null {
  return value && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

/** Reads the page's search params, ignoring anything it doesn't recognise. */
export function parseIssuesQuery(
  params: Record<string, string | string[] | undefined>,
): IssuesQuery {
  const get = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  return {
    view: pick(get('view'), ISSUE_VIEWS) ?? 'open',
    filter: pick(get('filter'), QUICK_FILTERS),
    sort: pick(get('sort'), ISSUE_SORTS) ?? 'priority',
    selected: get('issue') || null,
  };
}

/**
 * A link to the Issues page with some choices changed and the rest kept.
 * Defaults are left out so the plain view stays at /issues. Changing the
 * view, filter or sort drops the selected issue, since it may no longer be
 * in the list.
 */
export function issuesHref(
  current: IssuesQuery,
  changes: Partial<IssuesQuery>,
): string {
  const next = { ...current, ...changes };
  if (
    !('selected' in changes) &&
    ('view' in changes || 'filter' in changes || 'sort' in changes)
  ) {
    next.selected = null;
  }
  const params = new URLSearchParams();
  if (next.view !== 'open') params.set('view', next.view);
  if (next.filter) params.set('filter', next.filter);
  if (next.sort !== 'priority') params.set('sort', next.sort);
  if (next.selected) params.set('issue', next.selected);
  const query = params.toString();
  return query ? `/issues?${query}` : '/issues';
}

export type FeedIssue = {
  id: string;
  title: string;
  severity: IssueSeverity;
  status: IssueStatus;
  priorityScore: number | null;
  impactAmount: number | null;
  impactCurrency: string | null;
  detectedAt: Date;
  assigneeId: string | null;
  insightType: string;
  confidence: ConfidenceLevel;
};

/** The columns every list of issues needs — shared so lists rank alike. */
export const FEED_ISSUE_SELECT = {
  id: true,
  title: true,
  severity: true,
  status: true,
  priorityScore: true,
  impactAmount: true,
  impactCurrency: true,
  detectedAt: true,
  assigneeId: true,
  insight: { select: { type: true, confidence: true } },
} satisfies Prisma.IssueSelect;

/** Decimal → number, so the result can cross into a client component. */
export function toFeedIssue(
  issue: Prisma.IssueGetPayload<{ select: typeof FEED_ISSUE_SELECT }>,
): FeedIssue {
  return {
    id: issue.id,
    title: issue.title,
    severity: issue.severity,
    status: issue.status,
    priorityScore: issue.priorityScore,
    impactAmount:
      issue.impactAmount === null ? null : Number(issue.impactAmount),
    impactCurrency: issue.impactCurrency,
    detectedAt: issue.detectedAt,
    assigneeId: issue.assigneeId,
    insightType: issue.insight.type,
    confidence: issue.insight.confidence,
  };
}

const CLOSED: IssueStatus[] = ['Resolved', 'Dismissed'];

export function isClosed(status: IssueStatus): boolean {
  return CLOSED.includes(status);
}

export function matchesFilter(
  issue: FeedIssue,
  filter: QuickFilter,
  userId: string,
): boolean {
  switch (filter) {
    case 'critical-high':
      return issue.severity === 'Critical' || issue.severity === 'High';
    case 'mine':
      return issue.assigneeId === userId;
    case 'unassigned':
      return issue.assigneeId === null;
    default:
      return (
        departmentForInsightType(issue.insightType)?.toLowerCase() === filter
      );
  }
}

/** How many issues in the current view each quick filter would show. */
export function countByFilter(
  issues: FeedIssue[],
  userId: string,
): Record<QuickFilter, number> {
  const counts = Object.fromEntries(
    QUICK_FILTERS.map((filter) => [filter, 0]),
  ) as Record<QuickFilter, number>;
  for (const issue of issues) {
    for (const filter of QUICK_FILTERS) {
      if (matchesFilter(issue, filter, userId)) counts[filter] += 1;
    }
  }
  return counts;
}

function byNullableDesc(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

/** Sorts a copy; ties fall back to the most recently detected first. */
export function sortIssues(issues: FeedIssue[], sort: IssueSort): FeedIssue[] {
  const newestFirst = (a: FeedIssue, b: FeedIssue) =>
    b.detectedAt.getTime() - a.detectedAt.getTime();
  return [...issues].sort((a, b) => {
    const primary =
      sort === 'priority'
        ? byNullableDesc(a.priorityScore, b.priorityScore)
        : sort === 'impact'
          ? byNullableDesc(a.impactAmount, b.impactAmount)
          : 0;
    return primary || newestFirst(a, b);
  });
}

export const ISSUE_STATUS_LABEL: Record<IssueStatus, string> = {
  Detected: 'Needs review',
  Reviewed: 'Reviewed',
  Acknowledged: 'Acknowledged',
  InProgress: 'In progress',
  Resolved: 'Resolved',
  Dismissed: 'Dismissed',
};

/**
 * The quiet line under a row's title. A weak-evidence issue leads with that
 * caveat, so it's never read as settled; otherwise it leads with when the
 * issue was detected. The status always follows.
 */
export function issueRowMeta(
  issue: Pick<FeedIssue, 'confidence' | 'status' | 'detectedAt'>,
  timeZone: string,
): string {
  const lead =
    issue.confidence === 'InsufficientEvidence'
      ? 'Not enough evidence'
      : issue.confidence === 'Low'
        ? 'Low confidence'
        : `Detected ${new Intl.DateTimeFormat('en-GB', {
            timeZone,
            day: 'numeric',
            month: 'short',
          }).format(issue.detectedAt)}`;
  return `${lead} · ${ISSUE_STATUS_LABEL[issue.status]}`;
}
