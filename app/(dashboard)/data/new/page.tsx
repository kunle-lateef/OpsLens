import { RoleName } from '@prisma/client';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { ImportSteps } from '@/components/data/ImportSteps';
import { CsvDropZone } from '@/components/data/UploadCsvForm';
import { buttonVariants } from '@/components/ui/Button';
import { ArrowLeft, Download } from '@/components/ui/icons';
import { getSession } from '@/lib/auth';
import { hasMinimumRole } from '@/lib/authz';
import { cn } from '@/lib/cn';
import { EXAMPLE_CSV_NAME } from '@/lib/data-import/example-csv';

const KICKER =
  'text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';

// What a row needs, in the importer's own terms (lib/data-import/normalize.ts):
// every row is one order and must name a customer; delivery, invoice and
// complaint columns ride on the same row.
const NEEDS = [
  {
    title: 'One order per row',
    body: 'Order ID, status, total, currency, order date, expected delivery',
  },
  {
    title: 'A customer',
    required: true,
    body: 'Name, ID or email. One is enough; rows without any are skipped',
  },
  {
    title: 'Delivery, if any',
    body: 'Status, carrier, dispatched and delivered dates, failure reason, warehouse, supplier',
  },
  {
    title: 'Invoice or complaint, if any',
    body: 'Amount, status, due and paid dates · category, severity, description',
  },
];

// Import step 1 (UX audit item 6, Figma 343:2350): say what a file needs
// and offer an example before the file picker opens.
export default async function NewImportPage() {
  const session = await getSession();
  if (!hasMinimumRole(session!.user.roleName, RoleName.Analyst)) {
    redirect('/data');
  }

  return (
    <div className="flex max-w-4xl flex-col gap-(--space-8)">
      <Link
        href="/data"
        className="inline-flex items-center gap-(--space-1) self-start rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Your data
      </Link>

      <header className="flex flex-col gap-(--space-3)">
        <ImportSteps status="New" />
        <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
          Import a CSV
        </h1>
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          Each row is one order. Column names don’t have to match: you’ll check
          where each one goes next. Nothing is imported until you review it.
        </p>
      </header>

      <div className="grid gap-(--space-8) lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex flex-col gap-(--space-6)">
          <CsvDropZone />

          <section aria-labelledby="row-needs">
            <h2 id="row-needs" className={cn(KICKER, 'pb-(--space-2)')}>
              What a row needs
            </h2>
            <ul className="grid gap-(--space-3) sm:grid-cols-2">
              {NEEDS.map((need) => (
                <li
                  key={need.title}
                  className="flex flex-col gap-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-4) py-(--space-3)"
                >
                  <span className="text-(--color-text-primary) [font:var(--font-label-md)]">
                    {need.title}
                    {need.required && (
                      <span className="text-(--color-high)"> · required</span>
                    )}
                  </span>
                  <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
                    {need.body}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="flex flex-col gap-(--space-3)">
          <h2 className={KICKER}>Example file</h2>
          <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
            {EXAMPLE_CSV_NAME} · three made-up orders using every column OpsLens
            reads. Fill it in, or compare it with your own export.
          </p>
          <a
            href="/data/example.csv"
            download={EXAMPLE_CSV_NAME}
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'sm' }),
              'self-start',
            )}
          >
            <Download size={16} aria-hidden="true" />
            Download example
          </a>
          <h2 className={cn(KICKER, 'pt-(--space-3)')}>This month</h2>
          <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
            An upload counts toward this month’s imports only when you press
            Import. Cancelling before then doesn’t use one.
          </p>
        </aside>
      </div>
    </div>
  );
}
