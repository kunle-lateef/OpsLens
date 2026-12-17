import { EXAMPLE_CSV_NAME, exampleCsv } from '@/lib/data-import/example-csv';

// The import's example file (UX audit item 6). Made-up rows, no workspace
// data, so it needs nothing from the session.
export function GET() {
  return new Response(exampleCsv(), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${EXAMPLE_CSV_NAME}"`,
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
