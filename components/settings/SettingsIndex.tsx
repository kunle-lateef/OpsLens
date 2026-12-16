import Link from 'next/link';

import { ArrowRight } from '@/components/ui/icons';

import { SignOutButton } from './SignOutButton';

export type SettingsSection = { label: string; href: string; summary: string };

// Settings on phones (Figma 313:562): each section with a one-line summary
// of what's in it, then Sign out. The design's Notifications row is left
// out until notification preferences exist.
export function SettingsIndex({
  sections,
  signedInAs,
}: {
  sections: SettingsSection[];
  signedInAs: string;
}) {
  return (
    <div className="flex flex-col gap-(--space-5)">
      <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
        Settings
      </h1>
      <ul className="flex flex-col rounded-(--radius-lg) border border-(--color-border-subtle)">
        {sections.map((section) => (
          <li
            key={section.href}
            className="border-b border-(--color-border-subtle) last:border-b-0"
          >
            <Link
              href={section.href}
              className="flex min-h-(--space-11) items-center gap-(--space-3) px-(--space-4) py-(--space-3) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none focus-visible:ring-inset"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-(--space-0-5)">
                <span className="text-(--color-text-primary) [font:var(--font-body)]">
                  {section.label}
                </span>
                <span className="truncate text-(--color-text-tertiary) [font:var(--font-caption)]">
                  {section.summary}
                </span>
              </span>
              <ArrowRight
                size={18}
                aria-hidden="true"
                className="shrink-0 text-(--color-text-tertiary)"
              />
            </Link>
          </li>
        ))}
      </ul>
      <SignOutButton />
      <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
        Signed in as {signedInAs}
      </p>
    </div>
  );
}
