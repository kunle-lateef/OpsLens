import { SettingsHeader } from '@/components/settings/SettingsHeader';
import { WorkspaceForm } from '@/components/settings/WorkspaceForm';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { isAdmin } from '@/lib/settings';

// Workspace settings (Figma 310:1828). The design's "Web address" field is
// left out: the slug isn't used in any URL, so showing one would be invented.
export default async function WorkspaceSettingsPage() {
  const session = await getSession();
  const { organizationId, roleName } = session!.user;

  const [organization, currencies] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: {
        name: true,
        industry: true,
        timezone: true,
        weeklyReportEnabled: true,
      },
    }),
    db.invoice.groupBy({
      by: ['currency'],
      where: { organizationId, currency: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { currency: 'desc' } },
      take: 1,
    }),
  ]);
  const currency = currencies[0]?.currency ?? null;

  return (
    <>
      <SettingsHeader
        title="Workspace"
        subtitle="The name, industry and time zone OpsLens uses for this workspace."
      />
      <WorkspaceForm
        workspace={organization}
        timeZones={Intl.supportedValuesOf('timeZone')}
        canEdit={isAdmin(roleName)}
      />
      <dl className="flex flex-col gap-(--space-5) border-t border-(--color-border-subtle) pt-(--space-7)">
        <ReadOnlyRow label="Morning brief">
          Built each time you open the Morning Brief, from your latest imported
          data, with dates in this workspace’s time zone.
        </ReadOnlyRow>
        <ReadOnlyRow label="Currency">
          {currency
            ? `Amounts show in the currency of your imported files — most invoices are in ${currency}.`
            : 'Amounts show in the currency of your imported files. OpsLens doesn’t convert between currencies.'}
        </ReadOnlyRow>
      </dl>
    </>
  );
}

function ReadOnlyRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-(--space-1)">
      <dt className="text-(--color-text-primary) [font:var(--font-label-md)]">
        {label}
      </dt>
      <dd className="text-(--color-text-secondary) [font:var(--font-body)]">
        {children}
      </dd>
    </div>
  );
}
