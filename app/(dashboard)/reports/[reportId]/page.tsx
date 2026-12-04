import { ReportsView } from '@/components/reports/ReportsView';
import { getSession } from '@/lib/auth';

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ reportId: string }>;
}) {
  const { reportId } = await params;
  const session = await getSession();
  // ReportsView looks the report up within this organization only, so an
  // id from another organization is a 404, not a leak.
  return (
    <ReportsView
      organizationId={session!.user.organizationId}
      roleName={session!.user.roleName}
      reportId={reportId}
    />
  );
}
