-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "isSample" BOOLEAN NOT NULL DEFAULT false;

-- The seeded demo workspace already exists in databases seeded before this
-- column did; flag it, and drop the "(Demo)" suffix from its name now that a
-- Demo tag shows beside it. Matches only the seed's fixed slug, so real
-- workspaces are untouched.
UPDATE "organizations"
SET "isSample" = true,
    "name" = 'Acme Commerce'
WHERE "slug" = 'acme-commerce-demo';
