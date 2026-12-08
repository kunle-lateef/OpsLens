// Audit log filters — client-safe (no db), shared by the filter bar, the
// page and the CSV export.

export const AUDIT_PERIODS = [7, 30, 90] as const;
export type AuditPeriod = (typeof AUDIT_PERIODS)[number];

export const AUDIT_CATEGORIES = {
  status: { label: 'Status changes', actions: ['issue.status_changed'] },
  decisions: { label: 'Decisions', actions: ['recommendation.decided'] },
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
  days: AuditPeriod;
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
      : 7,
  };
}

/** The same filters as a query string, for the CSV link. */
export function auditFiltersQuery(filters: AuditFilters): string {
  const params = new URLSearchParams();
  if (filters.person) params.set('person', filters.person);
  if (filters.category) params.set('action', filters.category);
  params.set('days', String(filters.days));
  return params.toString();
}
