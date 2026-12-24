import { ReportsView } from '@/components/reports/ReportsView';
import { getSession } from '@/lib/auth';

// Weekly reports — see the master spec's section 24 and Figma 71:3123.
// Shows the latest report; reports are written every Monday
// (lib/weekly-report-schedule.ts) or on demand from the button beside the list.
export default async function ReportsPage() {
  const session = await getSession();
  return (
    <ReportsView
      organizationId={session!.user.organizationId}
      roleName={session!.user.roleName}
    />
  );
}
