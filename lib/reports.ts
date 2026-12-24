import { z } from 'zod';

import {
  weeklyMemoOutputSchema,
  weeklyReportOutputSchema,
  type WeeklyMemoOutput,
} from '@/lib/ai/schemas';

// Pure logic for Reports (Figma "Reports — Weekly memo", 71:3123): giving
// the model short refs for real issues, turning its refs back into issue
// ids (rejecting any it wasn't offered), reading what a stored report
// holds, and the dates on the page. No database access, so it's unit-tested.

export const MEMO_VERSION = 2;

/** "I1", "I2"… for the issues offered to the model, in the order given. */
export function issueRefs(issueIds: string[]): Map<string, string> {
  return new Map(issueIds.map((id, index) => [`I${index + 1}`, id]));
}

const itemSchema = z.object({
  text: z.string(),
  issueId: z.string().nullable(),
});

/** What a memo report stores: the model's words, with real issue ids. */
export const storedMemoSchema = z.object({
  version: z.literal(MEMO_VERSION),
  headline: z.string(),
  summary: z.string(),
  wentWrong: z.array(itemSchema),
  worthWatching: z.array(itemSchema),
  wentWell: z.array(itemSchema),
  estimates: z.array(z.object({ text: z.string(), issueId: z.string() })),
  recommendations: z.array(
    z.object({
      title: z.string(),
      reason: z.string(),
      issueId: z.string().nullable(),
    }),
  ),
});

export type StoredMemo = z.infer<typeof storedMemoSchema>;
export type MemoItem = z.infer<typeof itemSchema>;

export type ResolveResult =
  { ok: true; memo: StoredMemo } | { ok: false; unknownRefs: string[] };

/**
 * Swaps every ref for the issue id it stands for. A ref that wasn't
 * offered means the model pointed at something that doesn't exist, so the
 * whole report is rejected rather than stored with a broken or made-up link.
 */
export function resolveMemoRefs(
  output: WeeklyMemoOutput,
  refs: Map<string, string>,
): ResolveResult {
  const unknown = new Set<string>();
  const idFor = (ref: string | null): string | null => {
    if (ref === null) return null;
    const id = refs.get(ref);
    if (!id) unknown.add(ref);
    return id ?? null;
  };
  const items = (list: WeeklyMemoOutput['wentWrong']) =>
    list.map((item) => ({ text: item.text, issueId: idFor(item.issueRef) }));

  const memo: StoredMemo = {
    version: MEMO_VERSION,
    headline: output.headline,
    summary: output.summary,
    wentWrong: items(output.wentWrong),
    worthWatching: items(output.worthWatching),
    wentWell: items(output.wentWell),
    estimates: output.estimates.map((e) => ({
      text: e.text,
      issueId: idFor(e.issueRef) ?? '',
    })),
    recommendations: output.recommendations.map((r) => ({
      title: r.title,
      reason: r.reason,
      issueId: idFor(r.issueRef),
    })),
  };
  return unknown.size > 0
    ? { ok: false, unknownRefs: [...unknown] }
    : { ok: true, memo };
}

export type LegacyReport = z.infer<typeof weeklyReportOutputSchema>;

export type ReportContent =
  { kind: 'memo'; memo: StoredMemo } | { kind: 'legacy'; legacy: LegacyReport };

/** Reads a stored report of either shape; null if it matches neither. */
export function parseReportContent(content: unknown): ReportContent | null {
  const memo = storedMemoSchema.safeParse(content);
  if (memo.success) return { kind: 'memo', memo: memo.data };
  const legacy = weeklyReportOutputSchema.safeParse(content);
  if (legacy.success) return { kind: 'legacy', legacy: legacy.data };
  return null;
}

/** Every issue a memo cites, once each. */
export function memoIssueIds(memo: StoredMemo): string[] {
  const ids = [
    ...memo.wentWrong,
    ...memo.worthWatching,
    ...memo.wentWell,
    ...memo.estimates,
    ...memo.recommendations,
  ].flatMap((item) => (item.issueId ? [item.issueId] : []));
  return [...new Set(ids)];
}

// Re-exported so the generator validates against the same schema it stores.
export { weeklyMemoOutputSchema };

function parts(date: Date, timeZone: string) {
  const get = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { timeZone, ...options }).format(date);
  return {
    day: get({ day: 'numeric' }),
    month: get({ month: 'short' }),
    year: get({ year: 'numeric' }),
  };
}

/**
 * "16–22 Nov", "26 Oct – 1 Nov", or with years when they differ. The end
 * is exclusive (a report runs up to the moment it was written), so a
 * period ending at midnight shows the day before.
 */
export function formatReportPeriod(
  start: Date,
  end: Date,
  timeZone: string,
): string {
  const last = new Date(end.getTime() - 1);
  const a = parts(start, timeZone);
  const b = parts(last, timeZone);
  if (a.year !== b.year)
    return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`;
  if (a.month !== b.month) return `${a.day} ${a.month} – ${b.day} ${b.month}`;
  if (a.day === b.day) return `${b.day} ${b.month}`;
  return `${a.day}–${b.day} ${b.month}`;
}

/** "Mon 23 Nov" in the organization's time zone. */
export function formatDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(date)
    .replace(',', '');
}

/** "Mon 23 Nov, 06:00" in the organization's time zone. */
export function formatWritten(date: Date, timeZone: string): string {
  const day = formatDay(date, timeZone);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return `${day}, ${time}`;
}
