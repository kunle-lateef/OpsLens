'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { updateWorkspace } from '@/app/(dashboard)/settings/actions';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { INDUSTRIES } from '@/lib/settings';

import { FIELD_LABEL_CLASSES, SELECT_CLASSES } from './fieldStyles';

type Workspace = {
  name: string;
  industry: string | null;
  timezone: string;
  weeklyReportEnabled: boolean;
};

export function WorkspaceForm({
  workspace,
  timeZones,
  canEdit,
}: {
  workspace: Workspace;
  timeZones: string[];
  canEdit: boolean;
}) {
  const initial = {
    name: workspace.name,
    industry: (INDUSTRIES as readonly string[]).includes(
      workspace.industry ?? '',
    )
      ? workspace.industry!
      : '',
    timezone: workspace.timezone,
    weeklyReportEnabled: workspace.weeklyReportEnabled,
  };
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isDirty =
    values.name !== saved.name ||
    values.industry !== saved.industry ||
    values.timezone !== saved.timezone ||
    values.weeklyReportEnabled !== saved.weeklyReportEnabled;
  const zones = timeZones.includes(values.timezone)
    ? timeZones
    : [values.timezone, ...timeZones];

  function set<K extends keyof typeof values>(
    key: K,
    value: (typeof values)[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!values.industry) {
      setError('Choose an industry.');
      return;
    }
    startTransition(async () => {
      const result = await updateWorkspace(values);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setSaved(values);
      toast.success('Workspace saved');
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-(--space-5)">
      {!canEdit && (
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          Only the Owner and Admins can change these.
        </p>
      )}
      <Input
        label="Workspace name"
        value={values.name}
        maxLength={80}
        required
        disabled={!canEdit}
        onChange={(event) => set('name', event.target.value)}
      />
      <div className="flex flex-col gap-(--space-2)">
        <label htmlFor="workspace-industry" className={FIELD_LABEL_CLASSES}>
          Industry
        </label>
        <select
          id="workspace-industry"
          value={values.industry}
          disabled={!canEdit}
          onChange={(event) => set('industry', event.target.value)}
          className={SELECT_CLASSES}
        >
          {!values.industry && <option value="">Choose an industry</option>}
          {INDUSTRIES.map((industry) => (
            <option key={industry} value={industry}>
              {industry}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-(--space-2)">
        <label htmlFor="workspace-timezone" className={FIELD_LABEL_CLASSES}>
          Time zone
        </label>
        <select
          id="workspace-timezone"
          value={values.timezone}
          disabled={!canEdit}
          aria-describedby="workspace-timezone-hint"
          onChange={(event) => set('timezone', event.target.value)}
          className={SELECT_CLASSES}
        >
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
        <p
          id="workspace-timezone-hint"
          className="text-(--color-text-tertiary) [font:var(--font-caption)]"
        >
          Dates, “today” and the morning brief follow this time zone.
        </p>
      </div>
      <label className="flex min-h-11 items-center justify-between gap-(--space-4)">
        <span className="flex flex-col gap-(--space-1)">
          <span className={FIELD_LABEL_CLASSES}>Weekly report</span>
          <span
            id="workspace-weekly-report-hint"
            className="text-(--color-text-secondary) [font:var(--font-body)]"
          >
            Written every Monday for the week before.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label="Weekly report"
          aria-describedby="workspace-weekly-report-hint"
          checked={values.weeklyReportEnabled}
          disabled={!canEdit}
          onChange={(event) => set('weeklyReportEnabled', event.target.checked)}
          className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-(--radius-full) border border-(--color-border-control) bg-(--color-surface-elevated) before:absolute before:top-1/2 before:left-0.5 before:size-3.5 before:-translate-y-1/2 before:rounded-(--radius-full) before:bg-(--color-text-secondary) before:transition-transform checked:border-(--color-brand-solid) checked:bg-(--color-brand-solid) checked:before:translate-x-4 checked:before:bg-white focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:before:transition-none"
        />
      </label>
      {error && (
        <p
          role="alert"
          className="text-(--color-critical) [font:var(--font-caption)]"
        >
          {error}
        </p>
      )}
      {canEdit && (
        <div className="flex gap-(--space-2)">
          <Button
            type="submit"
            size="sm"
            disabled={!isDirty}
            pending={isPending}
            pendingLabel="Saving…"
          >
            Save changes
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!isDirty || isPending}
            onClick={() => {
              setValues(saved);
              setError(null);
            }}
          >
            Cancel
          </Button>
        </div>
      )}
    </form>
  );
}
