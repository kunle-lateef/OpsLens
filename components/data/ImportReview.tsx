'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import {
  backToMapping,
  cancelImport,
  startImport,
} from '@/app/(dashboard)/data/actions';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

const QUIET =
  'rounded-(--radius-sm) text-(--color-text-secondary) [font:var(--font-label-md)] hover:text-(--color-text-primary) hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-50';

/**
 * "Cancel import" on Map columns and Review (UX audit item 6). Asks once
 * inline, since it deletes the uploaded file; nothing has been imported.
 */
export function CancelImportButton({
  dataImportId,
  className,
}: {
  dataImportId: string;
  className?: string;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className={cn(QUIET, className)}
      >
        Cancel import
      </button>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex flex-wrap items-center gap-(--space-2) [font:var(--font-caption)]',
        className,
      )}
    >
      <span className="text-(--color-text-secondary)">
        Delete this upload? Nothing was imported.
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await cancelImport({ dataImportId });
            if (!result.ok) {
              setError(result.error.message);
              return;
            }
            router.push('/data');
          })
        }
        className="rounded-(--radius-sm) text-(--color-critical) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-50"
      >
        {pending ? 'Cancelling…' : 'Yes, cancel'}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => setAsking(false)}
        className={QUIET}
      >
        Keep it
      </button>
      {error && (
        <span role="alert" className="w-full text-(--color-critical)">
          {error}
        </span>
      )}
    </span>
  );
}

/**
 * The review step's footer: Import, Back to columns, Cancel import.
 * willImport is null when the file couldn't be counted, so there's no
 * Import button to press.
 */
export function ImportReviewActions({
  dataImportId,
  willImport,
}: {
  dataImportId: string;
  willImport: number | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'import' | 'back' | null>(null);

  async function run(kind: 'import' | 'back') {
    setPending(kind);
    setError(null);
    const result =
      kind === 'import'
        ? await startImport({ dataImportId })
        : await backToMapping({ dataImportId });
    if (!result.ok) {
      setError(result.error.message);
      setPending(null);
      return;
    }
    router.refresh();
  }

  const rows =
    willImport === null
      ? ''
      : `${willImport.toLocaleString('en-GB')} ${willImport === 1 ? 'row' : 'rows'}`;

  return (
    <div className="flex flex-wrap items-center gap-(--space-3) border-t border-(--color-border-subtle) pt-(--space-4)">
      <CancelImportButton dataImportId={dataImportId} />
      <p className="flex-1 text-right text-(--color-text-tertiary) [font:var(--font-caption)] max-sm:hidden">
        Nothing is saved until you press Import.
      </p>
      {error && (
        <p
          role="alert"
          className="w-full text-(--color-critical) [font:var(--font-caption)]"
        >
          {error}
        </p>
      )}
      <Button
        variant="secondary"
        onClick={() => run('back')}
        disabled={pending !== null}
        pending={pending === 'back'}
        pendingLabel="Opening…"
      >
        Back to columns
      </Button>
      {willImport !== null && (
        <Button
          onClick={() => run('import')}
          disabled={pending !== null || willImport === 0}
          pending={pending === 'import'}
          pendingLabel="Starting import…"
        >
          {`Import ${rows}`}
        </Button>
      )}
    </div>
  );
}
