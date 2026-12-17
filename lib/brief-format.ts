// Pure formatting for the Morning Brief. Kept apart from lib/morning-brief.ts
// (which queries the database) so every sentence the page prints from a
// number can be tested without one.

/** "109 last week · +30%" style comparison for a this-week vs last-week count. */
export function describeWeekChange(
  thisWeek: number,
  lastWeek: number,
  /** True when the figure counts an earlier week, not the current one. */
  earlierWeek = false,
): string {
  const previous = earlierWeek ? 'the week before' : 'last week';
  if (lastWeek === 0) {
    if (thisWeek !== 0) return `None ${previous}`;
    return earlierWeek
      ? 'None that week or the week before'
      : 'None this week or last';
  }
  if (thisWeek === lastWeek) return `${lastWeek} ${previous} · no change`;
  const percent = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);
  const sign = percent > 0 ? '+' : '−';
  return `${lastWeek} ${previous} · ${sign}${Math.abs(percent)}%`;
}

export type HealthPoint = { overall: number; capturedAt: Date };

export type HealthChange = { delta: number; since: string };

function calendarDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * The change between the two most recent daily health snapshots, labelled
 * honestly: "since yesterday" only when the earlier snapshot really is from
 * the day before; otherwise the date it was taken ("since Mon 23 Nov"),
 * since a page that went unviewed for a week has no snapshot for yesterday.
 * Null when the latest snapshot isn't from today or there's nothing earlier.
 */
export function describeHealthChange(
  history: HealthPoint[],
  now: Date,
  timeZone: string,
): HealthChange | null {
  if (history.length < 2) return null;
  const latest = history[history.length - 1];
  const previous = history[history.length - 2];
  if (calendarDay(latest.capturedAt, timeZone) !== calendarDay(now, timeZone)) {
    return null;
  }

  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const since =
    calendarDay(previous.capturedAt, timeZone) ===
    calendarDay(yesterday, timeZone)
      ? 'yesterday'
      : new Intl.DateTimeFormat('en-GB', {
          timeZone,
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        })
          .format(previous.capturedAt)
          .replace(',', '');

  return { delta: latest.overall - previous.overall, since };
}

/** "−4 since yesterday" / "+2 since Mon 23 Nov" / "No change since yesterday". */
export function formatHealthChange({ delta, since }: HealthChange): string {
  if (delta === 0) return `No change since ${since}`;
  return `${delta > 0 ? '+' : '−'}${Math.abs(delta)} since ${since}`;
}

/** A plain number for an evidence value: "1,204", "3.5". */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(
    value,
  );
}

/** The short value beside an evidence row: "14, was 6", "14", or null. */
export function formatEvidenceValue(
  metricValue: number | null,
  comparisonValue: number | null,
): string | null {
  if (metricValue === null) return null;
  if (comparisonValue === null) return formatNumber(metricValue);
  return `${formatNumber(metricValue)}, was ${formatNumber(comparisonValue)}`;
}

/**
 * A compact money amount ("₦28.6m"). Falls back to the bare number plus the
 * stored code when the code isn't one Intl recognises, and to the bare
 * number when no currency was recorded — never a guessed symbol.
 */
export function formatMoney(amount: number, currency: string | null): string {
  const compact = { notation: 'compact', maximumFractionDigits: 1 } as const;
  if (!currency) {
    return new Intl.NumberFormat('en-GB', compact).format(amount);
  }
  try {
    return new Intl.NumberFormat('en-GB', {
      ...compact,
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    }).format(amount);
  } catch {
    return `${new Intl.NumberFormat('en-GB', compact).format(amount)} ${currency}`;
  }
}

/** "TUESDAY 24 NOVEMBER" in the organization's time zone. */
export function formatBriefDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
    .format(now)
    .replace(',', '')
    .toUpperCase();
}

/**
 * "Detected today, 06:04" / "Detected Sun 16 Aug". Shown beside the
 * Brief's headline so an issue first seen weeks ago never reads as this
 * morning's news under today's date.
 */
export function formatDetected(
  now: Date,
  detectedAt: Date,
  timeZone: string,
): string {
  return `Detected ${formatWhen(now, detectedAt, timeZone)}`;
}

/** "today, 06:04" for a time today, otherwise "Sun 16 Aug". */
export function formatWhen(now: Date, date: Date, timeZone: string): string {
  if (calendarDay(date, timeZone) === calendarDay(now, timeZone)) {
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
    return `today, ${time}`;
  }
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(date)
    .replace(',', '');
}
