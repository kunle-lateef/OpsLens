import { cva } from 'class-variance-authority';

import {
  AlertDiamond,
  AlertTriangle,
  AlertCircle,
  Info,
  type AppIcon,
} from '@/components/ui/icons';
import { cn } from '@/lib/cn';

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Informational';

const SEVERITY_CONFIG: Record<
  Severity,
  { token: string; icon: AppIcon; label: string }
> = {
  Critical: {
    token: '--color-critical',
    icon: AlertDiamond,
    label: 'Critical severity',
  },
  High: { token: '--color-high', icon: AlertTriangle, label: 'High severity' },
  Medium: {
    token: '--color-medium',
    icon: AlertCircle,
    label: 'Medium severity',
  },
  Low: { token: '--color-neutral', icon: Info, label: 'Low severity' },
  Informational: {
    token: '--color-neutral',
    icon: Info,
    label: 'Informational',
  },
};

const severityBadgeVariants = cva('inline-flex items-center', {
  variants: {
    variant: {
      // Filled pill — black text on the severity fill (see the contrast note
      // below). The default everywhere severity needs to stand out.
      filled:
        'gap-(--space-1) rounded-(--radius-full) px-(--space-2) py-(--space-0-5) text-black [font:var(--font-label)]',
      // Icon in the severity colour beside plain secondary text — for dense
      // ranked lists (Morning Brief) where a column of filled pills would
      // outshout the titles. Icon + word, so never colour alone.
      inline:
        'gap-(--space-1-5) text-(--color-text-secondary) [font:var(--font-caption)]',
      // Icon alone, for list rows where the severity column would crowd the
      // title (Issues list). Each severity has its own icon shape, so it
      // still isn't colour alone; the word stays available as the
      // accessible name and a hover title.
      icon: '',
    },
  },
  defaultVariants: { variant: 'filled' },
});

type SeverityBadgeProps = {
  /** IssueSeverity ('Critical'|'High'|'Medium'|'Low') or NotificationSeverity (same, with 'Informational' instead of 'Low') — see code-style.md for why these stay distinct enums. */
  severity: Severity;
  variant?: 'filled' | 'inline' | 'icon';
  /**
   * Say "High severity" rather than "High" where the badge stands alone
   * beside other High/Medium/Low words (Issue Detail's header, UX audit t7).
   */
  withNoun?: boolean;
  className?: string;
};

/**
 * The only component that should ever render an IssueSeverity or
 * NotificationSeverity indicator — see design-system.md's Color semantics
 * table and component-builder/SKILL.md's Trust-Model-Aware Components.
 * Filled badge, always with an icon and a text label — never color alone.
 *
 * Accessibility note (measured during the Phase 7 audit): white text on
 * these fill colors fails WCAG AA (4.5:1) badly in dark mode for every
 * severity — as low as 1.76:1 for Medium. Black text is the better choice
 * in every case except a ~0.19 shortfall for High in light mode (4.49 vs.
 * the 4.5 threshold, i.e. effectively a wash), so black is used uniformly
 * here rather than a per-severity/per-theme lookup this component has no
 * way to evaluate (theme is CSS-only; there's no theme value available in
 * this server component to branch on).
 *
 * Critical's fill value (`--color-critical`) was changed in a later pass of
 * the same audit specifically because black-on-fill still missed AA with
 * the original hue (4.80 dark / 4.66 light) — see design-system.md's
 * Accessibility section. The new value clears ~5.9:1 with black text in
 * both themes, closing that gap without any change needed here. The icon +
 * text label still means severity is never conveyed by color alone.
 */
export function SeverityBadge({
  severity,
  variant = 'filled',
  withNoun = false,
  className,
}: SeverityBadgeProps) {
  const config = SEVERITY_CONFIG[severity];
  const Icon = config.icon;

  return (
    <span
      role="status"
      aria-label={config.label}
      title={variant === 'icon' ? severity : undefined}
      className={cn(severityBadgeVariants({ variant }), className)}
      style={
        variant === 'filled'
          ? { backgroundColor: `var(${config.token})` }
          : undefined
      }
    >
      {/* Wrapped so the inline variant can colour just the icon; the icon
          component takes no style prop. */}
      <span
        aria-hidden="true"
        className="inline-flex shrink-0"
        style={
          variant !== 'filled' ? { color: `var(${config.token})` } : undefined
        }
      >
        <Icon size={variant === 'filled' ? 12 : variant === 'icon' ? 16 : 14} />
      </span>
      {variant !== 'icon' && (withNoun ? config.label : severity)}
    </span>
  );
}
