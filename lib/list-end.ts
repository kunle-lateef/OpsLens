// The line that closes the Brief's ranked issues and the Issues list
// (UX audit m3, Figma 368:476 and 368:623). A list that just stops can read
// as "did it load?"; this says it's the end, and when nothing waits on a
// decision, that you're caught up. It says how far the data runs rather
// than a clock time: OpsLens reads what was uploaded, it doesn't check on
// a timer.

export type ListEnd = {
  /** Show the calm check: nothing is waiting on a decision. */
  caughtUp: boolean;
  title: string;
  body: string | null;
  meta: string | null;
};

function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`;
}

/**
 * `shown` is how many rows the list shows, `open` how many open issues
 * there are, `pending` how many suggestions await a decision, `through`
 * "Sun 13 Sept" or null when there's no data. Null when the list is empty:
 * the empty state speaks for itself.
 */
export function listEnd({
  shown,
  open,
  pending,
  through,
}: {
  shown: number;
  open: number;
  pending: number;
  through: string | null;
}): ListEnd | null {
  if (shown === 0) return null;
  const dataLine = through ? `Data through ${through}` : null;
  if (pending === 0) {
    return {
      caughtUp: true,
      title: 'All caught up',
      body: 'Nothing is waiting on your decision.',
      meta: dataLine,
    };
  }
  const waiting = `${plural(pending, 'decision', 'decisions')} still waiting`;
  return {
    caughtUp: false,
    title:
      shown >= open
        ? `That’s all ${plural(open, 'open issue', 'open issues')}`
        : `That’s the top ${shown.toLocaleString('en-GB')} of ${plural(open, 'open issue', 'open issues')}`,
    body: null,
    meta: dataLine ? `${waiting} · ${dataLine}` : waiting,
  };
}
