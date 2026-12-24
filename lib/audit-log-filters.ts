// Audit log filters — client-safe (no db), shared by the filter bar, the
// page and the CSV export.

export const AUDIT_PERIODS = [7, 30, 90] as const;
export type AuditPeriod = (typeof AUDIT_PERIODS)[number];

/** What the latest entry of each category is called: "the latest decision". */
const CATEGORY_NOUN = {
  status: 'status change',
  decisions: 'decision',
  feedback: 'feedback',
  members: 'member change',
  workspace: 'workspace change',
} as const;

export const AUDIT_CATEGORIES = {
  status: { label: 'Status changes', actions: ['issue.status_changed'] },
  decisions: { label: 'Decisions', actions: ['recommendation.decided'] },
  feedback: { label: 'Feedback', actions: ['issue.cause_feedback'] },
  members: {
    label: 'Members',
    actions: [
      'member.invited',
      'member.invite_revoked',
      'member.joined',
      'member.role_changed',
      'member.removed',
    ],
  },
  workspace: { label: 'Workspace', actions: ['workspace.updated'] },
} as const;
export type AuditCategory = keyof typeof AUDIT_CATEGORIES;

export type AuditFilters = {
  person: string | null;
  category: AuditCategory | null;
  /** Null is all time, the default (UX audit p3). */
  days: AuditPeriod | null;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Filters from the URL; anything unrecognised falls back to the default. */
export function parseAuditFilters(params: {
  person?: string | string[];
  action?: string | string[];
  days?: string | string[];
}): AuditFilters {
  const person = first(params.person)?.slice(0, 64) || null;
  const action = first(params.action);
  const days = Number(first(params.days));
  return {
    person,
    category:
      action && action in AUDIT_CATEGORIES ? (action as AuditCategory) : null,
    days: (AUDIT_PERIODS as readonly number[]).includes(days)
      ? (days as AuditPeriod)
      : null,
  };
}

/** The same filters as a query string, for the CSV link. */
export function auditFiltersQuery(filters: AuditFilters): string {
  const params = new URLSearchParams();
  if (filters.person) params.set('person', filters.person);
  if (filters.category) params.set('action', filters.category);
  if (filters.days) params.set('days', String(filters.days));
  return params.toString();
}

/**
 * When a period hides everything, when the latest matching entry was:
 * "Tunde Bello’s latest decision was on Thu 10 Sept." (UX audit p3).
 */
export function latestEntryText(
  filters: AuditFilters,
  personLabel: string | null,
  at: Date,
  timeZone: string,
): string {
  const noun = filters.category ? CATEGORY_NOUN[filters.category] : 'entry';
  const day = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(at);
  const subject = personLabel
    ? `${personLabel}’s latest ${noun}`
    : `The latest ${noun}`;
  return `${subject} was on ${day.replace(',', '')}.`;
}
