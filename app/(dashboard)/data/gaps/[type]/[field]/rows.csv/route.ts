import { getSession } from '@/lib/auth';
import { dataTypeByKey, keyFieldOf, toCsv } from '@/lib/data-sources';
import { getGapRows } from '@/lib/data-sources-data';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';

// "Download these rows" on the fix-a-gap page: every row in the window that
// is missing the key field, as CSV. Scoped to the session's organization —
// the type and field in the URL only pick a definition from DATA_TYPES.
// Cells are neutralised against spreadsheet formulas by csvCell.
const MAX_ROWS = 10_000;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ type: string; field: string }> },
) {
  const session = await getSession();
  if (!session?.user) {
    return new Response('Sign in to download this file.', { status: 401 });
  }
  const organizationId = session.user.organizationId;

  const { type: typeKey, field } = await params;
  const type = dataTypeByKey(typeKey);
  const keyField = type && keyFieldOf(type, field);
  if (!type || !keyField) {
    return new Response('Not found.', { status: 404 });
  }

  const limit = await rateLimit(`gap-csv:${organizationId}`, 20, 60_000);
  if (!limit.allowed) {
    return new Response('Too many downloads. Try again in a minute.', {
      status: 429,
    });
  }

  const table = await getGapRows(
    organizationId,
    type,
    keyField,
    new Date(),
    MAX_ROWS,
  );
  logger.info('data_gap.downloaded', {
    organizationId,
    type: type.key,
    field: keyField.field,
    rows: table.rows.length,
  });

  const fileName = `${type.key}-missing-${keyField.field}.csv`;
  return new Response(toCsv(table.headers, table.rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
