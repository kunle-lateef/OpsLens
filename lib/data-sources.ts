// Data Sources (Figma "Data — Sources", 71:526): one row per kind of
// record, with how complete its key fields are. Pure — config and maths
// only, so it's unit-tested; the queries live in lib/data-sources-data.ts.
//
// Completeness is a developer-approved definition: for each data type, the
// share of rows added in the WINDOW_DAYS days up to the newest row added
// (so an old import still shows how complete it was) that have each key field
// filled, counting only the rows the field applies to (an undelivered
// delivery has no delivered date yet, so it isn't counted as a gap). A
// type's completeness is its weakest key field, so the number and the
// sentence beside it always describe the same gap. Change KEY_FIELDS here
// and in design-system.md's Data Sources section together.

export const WINDOW_DAYS = 30;
/** Below this share filled, a key field puts its data type in Needs attention. */
export const NEEDS_ATTENTION_BELOW = 0.9;

export type DataTypeKey =
  | 'orders'
  | 'deliveries'
  | 'invoices'
  | 'complaints'
  | 'customers'
  | 'suppliers'
  | 'inventory'
  | 'payments';

export type KeyField = {
  field: string;
  /** "delivered date" — reads inside a sentence. */
  label: string;
  /**
   * When the field only applies to some rows: rows whose status equals
   * this (case-insensitive). Others aren't counted either way.
   */
  appliesWhenStatus?: string;
  /** A text column, where an empty string also counts as missing. */
  text?: boolean;
};

export type DataTypeConfig = {
  key: DataTypeKey;
  /** "Deliveries" */
  label: string;
  /** "deliveries" — plural noun inside a sentence. */
  noun: string;
  /** "delivery" — the singular, for a count of one. */
  nounOne: string;
  /** The mapping entity a CSV column feeds; null when files can't feed it. */
  entity: string | null;
  keyFields: KeyField[];
  /** True when rows have no createdAt to window on (stock is a snapshot). */
  snapshot?: boolean;
};

export const DATA_TYPES: DataTypeConfig[] = [
  {
    key: 'orders',
    label: 'Orders',
    noun: 'orders',
    nounOne: 'order',
    entity: 'Order',
    keyFields: [
      { field: 'orderedAt', label: 'order date' },
      { field: 'expectedDeliveryAt', label: 'expected delivery date' },
      { field: 'totalAmount', label: 'order total' },
    ],
  },
  {
    key: 'deliveries',
    label: 'Deliveries',
    noun: 'deliveries',
    nounOne: 'delivery',
    entity: 'Delivery',
    keyFields: [
      { field: 'dispatchedAt', label: 'dispatched date' },
      {
        field: 'deliveredAt',
        label: 'delivered date',
        appliesWhenStatus: 'delivered',
      },
    ],
  },
  {
    key: 'invoices',
    label: 'Invoices',
    noun: 'invoices',
    nounOne: 'invoice',
    entity: 'Invoice',
    keyFields: [
      { field: 'dueAt', label: 'due date' },
      { field: 'paidAt', label: 'paid date', appliesWhenStatus: 'paid' },
    ],
  },
  {
    key: 'complaints',
    label: 'Complaints',
    noun: 'complaints',
    nounOne: 'complaint',
    entity: 'Complaint',
    keyFields: [{ field: 'category', label: 'category', text: true }],
  },
  {
    key: 'customers',
    label: 'Customers',
    noun: 'customers',
    nounOne: 'customer',
    entity: 'Customer',
    keyFields: [{ field: 'email', label: 'email', text: true }],
  },
  {
    key: 'suppliers',
    label: 'Suppliers',
    noun: 'suppliers',
    nounOne: 'supplier',
    entity: 'Supplier',
    keyFields: [],
  },
  {
    key: 'inventory',
    label: 'Inventory',
    noun: 'stock lines',
    nounOne: 'stock line',
    entity: null,
    keyFields: [{ field: 'reorderThreshold', label: 'reorder level' }],
    snapshot: true,
  },
  {
    key: 'payments',
    label: 'Payments',
    noun: 'payments',
    nounOne: 'payment',
    entity: null,
    keyFields: [{ field: 'paidAt', label: 'paid date' }],
  },
];

export function dataTypeByKey(key: string): DataTypeConfig | undefined {
  return DATA_TYPES.find((type) => type.key === key);
}

export function keyFieldOf(
  type: DataTypeConfig,
  field: string,
): KeyField | undefined {
  return type.keyFields.find((keyField) => keyField.field === field);
}

export type FieldCount = {
  field: string;
  /** Rows the field applies to. */
  applicable: number;
  /** Of those, rows where it's empty. */
  missing: number;
};

export type FieldGap = FieldCount & { label: string; share: number };

/** Share filled, 0–1; null when no rows apply. */
export function filledShare(count: FieldCount): number | null {
  if (count.applicable === 0) return null;
  return (count.applicable - count.missing) / count.applicable;
}

/** The weakest key field, or null when none has rows to measure. */
export function weakestField(
  type: DataTypeConfig,
  counts: FieldCount[],
): FieldGap | null {
  let weakest: FieldGap | null = null;
  for (const count of counts) {
    const share = filledShare(count);
    const keyField = keyFieldOf(type, count.field);
    if (share === null || !keyField) continue;
    if (!weakest || share < weakest.share) {
      weakest = { ...count, label: keyField.label, share };
    }
  }
  return weakest;
}

export type SourceStatus =
  /** A key field is below NEEDS_ATTENTION_BELOW. */
  | 'gap'
  /** Files can feed it, but none has. */
  | 'no-file'
  /** Its newest record is older than STALE_AFTER_DAYS (lib/data-through.ts). */
  | 'out-of-date'
  | 'up-to-date'
  /** No CSV mapping target exists for it yet. */
  | 'not-importable';

export function sourceStatus(
  type: DataTypeConfig,
  totalRows: number,
  weakest: FieldGap | null,
  stale = false,
): SourceStatus {
  if (weakest && weakest.share < NEEDS_ATTENTION_BELOW) return 'gap';
  if (!type.entity) return 'not-importable';
  if (totalRows === 0) return 'no-file';
  if (stale) return 'out-of-date';
  return 'up-to-date';
}

/** "612 deliveries have no delivered date" */
export function gapSentence(type: DataTypeConfig, gap: FieldGap): string {
  const noun = gap.missing === 1 ? type.nounOne : type.noun;
  const verb = gap.missing === 1 ? 'has' : 'have';
  return `${gap.missing.toLocaleString('en-GB')} ${noun} ${verb} no ${gap.label}`;
}

/** "82% complete"; whole percent, never rounded up to 100 while a gap remains. */
export function completenessText(share: number): string {
  const percent = share < 1 ? Math.min(99, Math.floor(share * 100)) : 100;
  return `${percent}% complete`;
}

/**
 * Neutralises spreadsheet formulas in a downloaded CSV cell: a value that
 * starts with = + - @ (or a tab/CR) is prefixed with ' so Excel and Sheets
 * show it as text rather than running it.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: (string | number | null)[][]) {
  return [headers, ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n');
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * When a file arrived, in the organization's time zone: "Today 06:46",
 * "Yesterday 18:02", or "12 Sept" / "12 Sept 2025" further back.
 */
export function formatFileTime(
  date: Date,
  now: Date,
  timeZone: string,
): string {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  const today = dayKey(now, timeZone);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000), timeZone);
  const key = dayKey(date, timeZone);
  if (key === today) return `Today ${time}`;
  if (key === yesterday) return `Yesterday ${time}`;
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date);
}

/** "an order date", "a due date" — the labels here all start with a sounded letter. */
export function withArticle(label: string): string {
  return `${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label}`;
}
