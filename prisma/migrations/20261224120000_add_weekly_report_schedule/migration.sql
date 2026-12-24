-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "weeklyReportEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "weeklyReportThrough" TIMESTAMP(3);
