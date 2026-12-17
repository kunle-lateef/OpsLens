import {
  TARGET_FIELDS,
  type TargetField,
} from '@/lib/data-import/target-fields';

// The example file on the import's first step (UX audit item 6): one column
// for every field OpsLens reads, named so each one maps by name, and three
// orders showing a delivery, an invoice and a complaint on the same row.
// Made-up values; built from TARGET_FIELDS so it can't drift from them.

const SAMPLES: Record<string, [string, string, string]> = {
  'Customer.externalId': ['CUS-201', 'CUS-202', 'CUS-203'],
  'Customer.name': ['Oja Home', 'Ikeja Mart', 'Lekki Grocers'],
  'Customer.email': [
    'orders@ojahome.example',
    'buying@ikejamart.example',
    'hello@lekkigrocers.example',
  ],
  'Customer.phone': ['+234 800 000 0101', '+234 800 000 0102', ''],
  'Customer.location': ['Lagos', 'Ikeja', 'Lekki'],
  'Order.externalId': ['ORD-3001', 'ORD-3002', 'ORD-3003'],
  'Order.status': ['delivered', 'delivered', 'cancelled'],
  'Order.totalAmount': ['125000', '48500', '72000'],
  'Order.currency': ['NGN', 'NGN', 'NGN'],
  'Order.orderedAt': ['2026-12-01', '2026-12-02', '2026-12-03'],
  'Order.expectedDeliveryAt': ['2026-12-04', '2026-12-05', '2026-12-06'],
  'Warehouse.name': ['Apapa', 'Apapa', 'Ikeja'],
  'Supplier.name': ['Supplier A', 'Supplier B', 'Supplier A'],
  'Delivery.status': ['delivered', 'delivered', ''],
  'Delivery.carrier': ['GIG Logistics', 'DHL', ''],
  'Delivery.dispatchedAt': ['2026-12-02', '2026-12-03', ''],
  'Delivery.deliveredAt': ['2026-12-04', '2026-12-08', ''],
  'Delivery.failureReason': ['', '', ''],
  'Invoice.amount': ['125000', '48500', ''],
  'Invoice.status': ['paid', 'unpaid', ''],
  'Invoice.dueAt': ['2026-12-15', '2026-12-16', ''],
  'Invoice.paidAt': ['2026-12-10', '', ''],
  'Complaint.category': ['', 'late delivery', ''],
  'Complaint.severity': ['', 'medium', ''],
  'Complaint.description': ['', 'Arrived three days late', ''],
};

/** The header OpsLens reads exactly for a target: its first synonym. */
export function exampleHeader(target: TargetField): string {
  return target.synonyms[0] ?? target.field;
}

function cell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function exampleCsv(): string {
  const lines = [TARGET_FIELDS.map(exampleHeader).join(',')];
  for (let row = 0; row < 3; row += 1) {
    lines.push(
      TARGET_FIELDS.map((t) =>
        cell(SAMPLES[`${t.entity}.${t.field}`]?.[row] ?? ''),
      ).join(','),
    );
  }
  return lines.join('\n') + '\n';
}

export const EXAMPLE_CSV_NAME = 'orders-example.csv';
