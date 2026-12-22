import {
  auditFiltersQuery,
  loadAuditLog,
  parseAuditFilters,
} from '@/lib/audit-log';
import { getSession } from '@/lib/auth';
import { toCsv } from '@/lib/data-sources';
import { db } from '@/lib/db';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';

// The audit log as filtered on screen, as CSV. Scoped to the session's
// organization; cells are neutralised against spreadsheet formulas by
// csvCell (via toCsv).
export async function GET(request: Request) {
  const session = await getSession();
  if (!session?.user) {
    return new Response('Sign in to download this file.', { status: 401 });
  }
  const { organizationId } = session.user;

  const limit = await rateLimit(`audit-csv:${organizationId}`, 10, 60_000);
  if (!limit.allowed) {
    return new Response('Too many downloads. Try again in a minute.', {
      status: 429,
    });
  }

  const url = new URL(request.url);
  const filters = parseAuditFilters(Object.fromEntries(url.searchParams));
  const now = new Date();
  const [organization, { rows }] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    }),
    loadAuditLog(organizationId, filters, now),
  ]);
  const when = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: organization.timezone,
  });

  logger.info('audit_log.exported', {
    organizationId,
    filters: auditFiltersQuery(filters),
    rows: rows.length,
  });

  const csv = toCsv(
    [`When (${organization.timezone})`, 'Person', 'What they did', 'Issue'],
    rows.map((row) => [
      when.format(row.at),
      row.person,
      row.description,
      row.issue?.title ?? '',
    ]),
  );
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="audit-log-${filters.days ? `last-${filters.days}-days` : 'all-time'}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
