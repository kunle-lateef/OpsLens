'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { upload } from '@vercel/blob/client';
import { createDataImport } from '@/app/(dashboard)/data/actions';
import { Button, buttonVariants } from '@/components/ui/Button';
import { CloudUpload } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
// Same limit as lib/data-import/csv.ts and the upload route; checked here
// too so a big file fails before it uploads.
const MAX_CSV_SIZE_BYTES = 10 * 1024 * 1024;

async function sha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Opens the import's first step (UX audit item 6). 'primary' is the page's
 * main "Upload a file" button; 'link' is the quiet per-row "Upload new".
 * Neither opens the file picker directly any more: step 1 says what a
 * file needs first.
 */
export function UploadCsvForm({
  label = 'Upload a file',
  variant = 'primary',
}: {
  label?: string;
  variant?: 'primary' | 'link';
}) {
  return variant === 'link' ? (
    <Link
      href="/data/new"
      className="rounded-(--radius-sm) whitespace-nowrap text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
    >
      {label}
    </Link>
  ) : (
    <Link href="/data/new" className={buttonVariants()}>
      {label}
    </Link>
  );
}

// Uploading, validating, mapping, processing — see design-system.md's
// Loading States: each stage is communicated honestly, never faked.
type Stage = 'idle' | 'uploading' | 'starting' | 'error';

/**
 * Step 1's drop zone (Figma 343:2350): drop or choose one CSV, which is
 * uploaded and opens Map columns. Nothing is imported yet, and the import
 * only counts toward the month's usage when the user presses Import.
 */
export function CsvDropZone() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const busy = stage === 'uploading' || stage === 'starting';

  async function send(file: File) {
    setError(null);
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      setError('That isn’t a CSV file. Export the sheet as CSV and try again.');
      setStage('error');
      return;
    }
    if (file.size > MAX_CSV_SIZE_BYTES) {
      setError('That file is over 10 MB. Split it into smaller files.');
      setStage('error');
      return;
    }
    setStage('uploading');
    try {
      const checksum = await sha256(file);
      const blob = await upload(file.name, file, {
        access: 'private',
        handleUploadUrl: '/api/uploads',
      });
      setStage('starting');
      const result = await createDataImport({
        fileName: file.name,
        checksum,
        blobUrl: blob.url,
      });
      if (!result.ok) {
        setError(result.error.message);
        setStage('error');
        return;
      }
      router.push(`/data/${result.data.dataImportId}`);
    } catch {
      setError("We couldn't upload this file. Please try again.");
      setStage('error');
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!busy) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const file = event.dataTransfer.files?.[0];
        if (file && !busy) void send(file);
      }}
      className={cn(
        'flex flex-col items-center gap-(--space-2) rounded-(--radius-lg) border-[1.5px] border-dashed px-(--space-4) py-(--space-10) text-center',
        over
          ? 'border-(--color-brand-accent) bg-(--color-brand-tint-subtle)'
          : 'border-(--color-border-strong)',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void send(file);
        }}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      <CloudUpload
        size={24}
        aria-hidden="true"
        className="text-(--color-text-tertiary)"
      />
      {/* Phones don't drag files, so they see the button alone. */}
      <p className="text-(--color-text-primary) [font:var(--font-body-emphasis)] max-sm:hidden">
        Drop a CSV here
      </p>
      <p className="text-(--color-text-tertiary) [font:var(--font-caption)] max-sm:hidden">
        or
      </p>
      <Button onClick={() => inputRef.current?.click()} disabled={busy}>
        {stage === 'uploading'
          ? 'Uploading…'
          : stage === 'starting'
            ? 'Reading the file…'
            : 'Choose a file'}
      </Button>
      <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
        CSV with a header row · up to 10 MB
      </p>
      {error && (
        <p
          role="alert"
          className="text-(--color-critical) [font:var(--font-caption)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
