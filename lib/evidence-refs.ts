// Record references for evidence (UX audit item 5). OpsLens gives the AI a
// numbered list of the events it may cite — E1, E2… — and keeps the map
// from reference to event id to itself. Every reference the AI returns is
// checked here before anything is saved; one it wasn't given rejects the
// insight, the same rule as the weekly report's issue refs
// (lib/reports.ts). Pure, so it's unit-tested.

export const MAX_REFS_PER_ROW = 500;

/** E1, E2… → event id, in the order the events were listed. */
export function eventRefs(eventIds: string[]): Map<string, string> {
  return new Map(eventIds.map((id, index) => [`E${index + 1}`, id]));
}

export type RefResolution =
  { ok: true; ids: string[] } | { ok: false; unknown: string[] };

/**
 * The event ids behind one evidence row's references, deduplicated in the
 * order cited. Any reference not in `refs` fails the whole row.
 */
export function resolveEventRefs(
  cited: string[],
  refs: Map<string, string>,
): RefResolution {
  const unknown: string[] = [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const raw of cited) {
    const ref = raw.trim().toUpperCase();
    const id = refs.get(ref);
    if (!id) {
      unknown.push(raw);
      continue;
    }
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return unknown.length > 0 ? { ok: false, unknown } : { ok: true, ids };
}

/**
 * Resolves every row of an insight. One bad reference anywhere rejects
 * the insight, so a row is never saved citing records it can't show.
 */
export function resolveRowRefs(
  rows: { recordRefs: string[] }[],
  refs: Map<string, string>,
): { ok: true; ids: string[][] } | { ok: false; unknown: string[] } {
  const all: string[][] = [];
  const unknown: string[] = [];
  for (const row of rows) {
    const result = resolveEventRefs(row.recordRefs, refs);
    if (result.ok) all.push(result.ids);
    else unknown.push(...result.unknown);
  }
  return unknown.length > 0 ? { ok: false, unknown } : { ok: true, ids: all };
}
