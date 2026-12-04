// What each column of an uploaded CSV looks like, saved on its DataMapping
// during validation so the Map columns step can show real values and the
// quality preview can say how many rows each mapping leaves empty. Pure,
// so it's unit-tested.

export const SAMPLE_COUNT = 3;
export const SAMPLE_MAX_LENGTH = 40;

export type ColumnProfile = {
  /** Up to SAMPLE_COUNT distinct non-empty values, in file order. */
  sampleValues: string[];
  /** Rows where the column is missing or only whitespace. */
  emptyCount: number;
};

function clip(value: string): string {
  return value.length > SAMPLE_MAX_LENGTH
    ? `${value.slice(0, SAMPLE_MAX_LENGTH - 1)}…`
    : value;
}

export function profileColumns(
  headers: string[],
  rows: Record<string, string | undefined>[],
): Record<string, ColumnProfile> {
  const profiles: Record<string, ColumnProfile> = {};
  for (const header of headers) {
    const samples: string[] = [];
    let emptyCount = 0;
    for (const row of rows) {
      const value = row[header]?.trim() ?? '';
      if (value === '') {
        emptyCount += 1;
        continue;
      }
      const sample = clip(value);
      if (samples.length < SAMPLE_COUNT && !samples.includes(sample)) {
        samples.push(sample);
      }
    }
    profiles[header] = { sampleValues: samples, emptyCount };
  }
  return profiles;
}
