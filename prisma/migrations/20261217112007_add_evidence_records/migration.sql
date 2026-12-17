-- AlterTable
ALTER TABLE "evidence" ADD COLUMN     "recordsChecked" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "evidence_records" (
    "id" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "operationalEventId" TEXT NOT NULL,

    CONSTRAINT "evidence_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "evidence_records_operationalEventId_idx" ON "evidence_records"("operationalEventId");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_records_evidenceId_operationalEventId_key" ON "evidence_records"("evidenceId", "operationalEventId");

-- AddForeignKey
ALTER TABLE "evidence_records" ADD CONSTRAINT "evidence_records_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "evidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_records" ADD CONSTRAINT "evidence_records_operationalEventId_fkey" FOREIGN KEY ("operationalEventId") REFERENCES "operational_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data: link the sample workspace's existing evidence to the records it
-- describes, so the demo shows the records panel straight away (UX audit
-- item 5). Scoped to the made-up demo organization only; real
-- organizations' older evidence stays unchecked and reads "Not linked to
-- records" until its next analysis run. Each pattern matches one evidence
-- row written by lib/intelligence/create-mock-fixture-issue.ts.
WITH demo_evidence AS (
  SELECT e."id", e."description", i."organizationId"
  FROM "evidence" e
  JOIN "insights" i ON i."id" = e."insightId"
  JOIN "organizations" o ON o."id" = i."organizationId"
  WHERE o."slug" = 'acme-commerce-demo'
    AND e."description" NOT LIKE '[MOCK]%'
),
links AS (
  SELECT d."id" AS "evidenceId", ev."id" AS "eventId"
  FROM demo_evidence d
  JOIN "operational_events" ev ON ev."organizationId" = d."organizationId"
  WHERE (d."description" LIKE 'Delivery delay count%' AND ev."type" = 'DELIVERY_DELAYED')
     OR (d."description" LIKE 'A supplier delay was recorded%' AND ev."type" = 'SUPPLIER_DELAY')
     OR (d."description" LIKE 'Overdue invoices among affected customers%' AND ev."type" = 'INVOICE_OVERDUE')
     OR (d."description" LIKE 'A warehouse backlog was recorded%' AND ev."type" = 'WAREHOUSE_BACKLOG')
)
INSERT INTO "evidence_records" ("id", "evidenceId", "operationalEventId")
SELECT gen_random_uuid()::text, "evidenceId", "eventId" FROM links;

UPDATE "evidence" SET "recordsChecked" = true
WHERE "id" IN (
  SELECT e."id"
  FROM "evidence" e
  JOIN "insights" i ON i."id" = e."insightId"
  JOIN "organizations" o ON o."id" = i."organizationId"
  WHERE o."slug" = 'acme-commerce-demo'
    AND e."description" NOT LIKE '[MOCK]%'
);
