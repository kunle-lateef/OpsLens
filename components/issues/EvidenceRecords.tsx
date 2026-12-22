'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import Link from 'next/link';
import { useState, useTransition } from 'react';

import { loadEvidenceRecords } from '@/app/(dashboard)/issues/actions';
import { X } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { recordsLabel, type EvidenceKind } from '@/lib/evidence-records';
import type { EvidenceRecords } from '@/lib/evidence-records-data';

const KICKER =
  'text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';

/** "MEASURED" / "OBSERVATION" — what kind of evidence a row is. */
export function EvidenceKindTag({
  kind,
  className,
}: {
  kind: EvidenceKind;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-block rounded-(--radius-sm) px-(--space-1-5) align-[0.1em] leading-[1.5] uppercase [font:var(--font-mono-caption)]',
        kind === 'Measured'
          ? 'bg-(--color-brand-tint-medium) text-(--color-brand-accent)'
          : 'bg-(--color-surface-elevated) text-(--color-text-secondary)',
        className,
      )}
    >
      {kind}
    </span>
  );
}

type State =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'ready'; data: EvidenceRecords }
  | { phase: 'error'; message: string };

/**
 * The Records cell of an evidence row (Figma "Issue Detail — Evidence
 * opens its records", 341:4559). With records, a link that opens the
 * records panel (341:5025): a side panel from sm up, a bottom sheet on
 * phones. Everything in it is read from the database when it opens
 * (lib/evidence-records-data.ts), never from the AI's text. Without
 * records it's plain text, so an unlinked row is never shown as checked.
 */
export function EvidenceRecordsButton({
  evidenceId,
  count,
  className,
}: {
  evidenceId: string;
  /** Linked records; null when the row predates checked references. */
  count: number | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ phase: 'idle' });
  const [, startTransition] = useTransition();

  if (!count) {
    return (
      <span
        className={cn(
          'text-(--color-text-tertiary) [font:var(--font-caption)]',
          className,
        )}
      >
        {recordsLabel(count)}
      </span>
    );
  }

  function load() {
    setState({ phase: 'loading' });
    startTransition(async () => {
      const result = await loadEvidenceRecords({ evidenceId });
      setState(
        result.ok
          ? { phase: 'ready', data: result.data }
          : { phase: 'error', message: result.error.message },
      );
    });
  }

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next && state.phase !== 'ready') load();
      }}
    >
      <DialogPrimitive.Trigger
        className={cn(
          'rounded-(--radius-sm) whitespace-nowrap text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
          className,
        )}
      >
        {recordsLabel(count)} →
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-(--color-overlay)" />
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] w-full flex-col gap-(--space-4) rounded-t-(--radius-xl) border-t border-(--color-border-subtle) bg-(--color-surface-base) px-(--space-5) pt-(--space-2) pb-[calc(var(--space-5)+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(0_0_0/0.35)] focus-visible:outline-none sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-auto sm:w-115 sm:rounded-none sm:border-t-0 sm:border-l sm:pt-(--space-5) sm:shadow-[-8px_0_24px_rgb(0_0_0/0.35)]">
          <span
            aria-hidden="true"
            className="mx-auto -mb-(--space-2) h-1 w-(--space-9) shrink-0 rounded-full bg-(--color-border-strong) sm:hidden"
          />
          <div className="flex items-start gap-(--space-2)">
            <div className="flex min-w-0 flex-1 flex-col gap-(--space-1)">
              {state.phase === 'ready' && (
                <EvidenceKindTag
                  kind={state.data.kind}
                  className="self-start"
                />
              )}
              <DialogPrimitive.Title className="text-(--color-text-primary) [font:var(--font-h3)]">
                {state.phase === 'ready'
                  ? state.data.description
                  : 'Records behind this evidence'}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-(--color-text-secondary) [font:var(--font-caption)]">
                {state.phase === 'ready'
                  ? [recordsLabel(state.data.total), state.data.range]
                      .filter(Boolean)
                      .join(' · ')
                  : recordsLabel(count)}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              aria-label="Close"
              className="flex size-(--space-9) shrink-0 items-center justify-center rounded-(--radius-md) text-(--color-text-secondary) hover:bg-(--color-surface-elevated) hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
            >
              <X size={18} aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          <div className="-mx-(--space-1) flex min-h-0 flex-1 flex-col gap-(--space-4) overflow-y-auto px-(--space-1)">
            {(state.phase === 'loading' || state.phase === 'idle') && (
              <p
                role="status"
                className="text-(--color-text-tertiary) [font:var(--font-caption)]"
              >
                Loading the records…
              </p>
            )}
            {state.phase === 'error' && (
              <p
                role="alert"
                className="text-(--color-critical) [font:var(--font-caption)]"
              >
                {state.message}
              </p>
            )}
            {state.phase === 'ready' && <RecordsBody data={state.data} />}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function RecordsBody({ data }: { data: EvidenceRecords }) {
  return (
    <>
      {data.claimed !== null && (
        <p className="rounded-(--radius-md) border border-[color-mix(in_srgb,var(--color-high)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-high)_12%,transparent)] px-(--space-3) py-(--space-2) text-(--color-text-primary) [font:var(--font-caption)]">
          OpsLens’s summary gives {data.claimed.toLocaleString('en-GB')}; this
          row cites {recordsLabel(data.total)}. The figures below are counted
          from the records.
        </p>
      )}

      {data.facts.length > 0 && (
        <div className="flex flex-col gap-(--space-2)">
          <dl className="grid grid-cols-2 gap-(--space-2)">
            {data.facts.map((fact) => (
              <div
                key={fact.label}
                className="flex flex-col-reverse gap-(--space-0-5) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3) py-(--space-2-5)"
              >
                <dt className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                  {fact.label}
                </dt>
                <dd className="text-lg text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)]">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            Counted from your records, not taken from OpsLens’s summary.
          </p>
        </div>
      )}

      <section aria-labelledby="evidence-records-list">
        <h3 id="evidence-records-list" className={cn(KICKER, 'pb-(--space-1)')}>
          Records · newest first
        </h3>
        <ul>
          {data.records.map((row) => (
            <li
              key={row.key}
              className="flex items-baseline gap-(--space-3) border-t border-(--color-border-subtle) py-(--space-2)"
            >
              <span className="shrink-0 text-(--color-text-primary) [font:var(--font-mono-label)]">
                {row.primary}
              </span>
              <span className="min-w-0 flex-1 text-(--color-text-secondary) [font:var(--font-caption)]">
                {row.detail}
              </span>
              {row.flag && (
                <span className="shrink-0 text-(--color-high) tabular-nums! [font:var(--font-figure-label)]">
                  {row.flag}
                </span>
              )}
            </li>
          ))}
        </ul>
        {data.total > data.records.length && (
          <p className="border-t border-(--color-border-subtle) pt-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)]">
            Showing the newest {data.records.length} of{' '}
            {data.total.toLocaleString('en-GB')}.
          </p>
        )}
      </section>

      <div className="flex flex-col gap-(--space-1) border-t border-(--color-border-subtle) pt-(--space-3) text-(--color-text-tertiary) [font:var(--font-caption)]">
        {data.sources.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {data.timelineHref && (
          <Link
            href={data.timelineHref}
            className="self-start rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
          >
            See these on Timeline →
          </Link>
        )}
      </div>
    </>
  );
}
