import { SettingsNav } from '@/components/settings/SettingsNav';

// Settings shell (Figma 310:1828): a 180px sub-nav beside a 720px column.
// On phones the sub-nav gives way to the section list at /settings and a
// back link on each section (see SettingsNav).
export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-(--space-3) pb-(--space-16) md:flex-row md:gap-(--space-16)">
      <SettingsNav />
      <div className="flex max-w-180 min-w-0 flex-1 flex-col gap-(--space-7)">
        {children}
      </div>
    </div>
  );
}
