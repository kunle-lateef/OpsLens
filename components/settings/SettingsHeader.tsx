export function SettingsHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start gap-(--space-3)">
      <div className="flex flex-1 flex-col gap-(--space-1)">
        <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
          {title}
        </h1>
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          {subtitle}
        </p>
      </div>
      {children}
    </header>
  );
}
