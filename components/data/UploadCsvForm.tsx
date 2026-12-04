'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { upload } from '@vercel/blob/client';
import { Button } from '@/components/ui/Button';
import { createDataImport } from '@/app/(dashboard)/data/actions';

async function sha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Uploading, validating, mapping, processing — see design-system.md's
// Loading States: each stage is communicated honestly, never faked.
type Stage = 'idle' | 'uploading' | 'starting' | 'error';

/**
 * Picks a CSV, uploads it and opens its import. 'primary' is the page's
 * main "Upload a file" button; 'link' is the quiet per-row "Upload new".
 */
export function UploadCsvForm({
  label = 'Upload a file',
  variant = 'primary',
}: {
  label?: string;
  variant?: 'primary' | 'link';
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState<string | null>(null);

  const busy = stage === 'uploading' || stage === 'starting';
  const buttonText =
    stage === 'uploading'
      ? 'Uploading…'
      : stage === 'starting'
        ? 'Starting import…'
        : label;

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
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
      className={
        variant === 'link'
          ? 'flex flex-col items-end gap-(--space-1)'
          : 'flex flex-col gap-(--space-2)'
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      {variant === 'link' ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="rounded-(--radius-sm) whitespace-nowrap text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-50"
        >
          {buttonText}
        </button>
      ) : (
        <Button onClick={() => inputRef.current?.click()} disabled={busy}>
          {buttonText}
        </Button>
      )}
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
