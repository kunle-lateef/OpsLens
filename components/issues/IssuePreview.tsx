import Link from 'next/link';
import type {
  ConfidenceLevel,
  IssueSeverity,
  IssueStatus,
} from '@prisma/client';

import { buttonVariants } from '@/components/ui/Button';
import { ConfidenceTag } from '@/components/ui/ConfidenceTag';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import {
  EvidencePanel,
  type EvidenceItem,
} from '@/components/issues/EvidencePanel';
import { IssueProperties } from '@/components/issues/IssueProperties';
import { KeyFacts, type KeyFact } from '@/components/issues/KeyFacts';
import {
  RecommendationCard,
  type RecommendationData,
} from '@/components/issues/RecommendationCard';
import { formatMoney, formatWhen } from '@/lib/brief-format';
import { cn } from '@/lib/cn';
import type { AssignableMember } from '@/lib/issue-members';
import { departmentForInsightType } from '@/lib/issues-feed';

export type IssuePreviewData = {
  id: string;
  title: string;
  severity: IssueSeverity;
  status: IssueStatus;
  impactAmount: number | null;
  impactCurrency: string | null;
  detectedAt: Date;
  assignee: { id: string; name: string } | null;
  insight: {
    type: string;
    summary: string;
    confidence: ConfidenceLevel;
    evidence: EvidenceItem[];
  };
  recommendation: RecommendationData | null;
};

type IssuePreviewProps = {
  issue: IssuePreviewData;
  now: Date;
  timeZone: string;
  /** For the Status and Owner menus. */
  members: AssignableMember[];
  currentUserId: string;
  canEdit: boolean;
  className?: string;
};

function capitalise(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The selected issue beside the list (Figma "Selected issue", 67:1159):
 * key facts, OpsLens's summary with its confidence and the evidence behind
 * it, then the suggested next step where the decision is made. The full
 * page keeps the likely cause, lifecycle and activity.
 */
export function IssuePreview({
  issue,
  now,
  timeZone,
  members,
  currentUserId,
  canEdit,
  className,
}: IssuePreviewProps) {
  const department = departmentForInsightType(issue.insight.type);
  const evidenceCount = issue.insight.evidence.length;
  const facts: KeyFact[] = [
    {
      label: 'Impact',
      value:
        issue.impactAmount === null
          ? 'Not estimated'
          : formatMoney(issue.impactAmount, issue.impactCurrency),
      muted: issue.impactAmount === null,
    },
    {
      label: 'Detected',
      value: capitalise(formatWhen(now, issue.detectedAt, timeZone)),
    },
  ];

  return (
    <article
      aria-labelledby="issue-preview-title"
      className={cn(
        'flex max-w-3xl flex-col gap-(--space-5) px-(--space-10) pt-(--space-7) pb-(--space-12)',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-(--space-3)">
        <div className="flex items-center gap-(--space-1-5) text-(--color-text-secondary) [font:var(--font-caption)]">
          <SeverityBadge severity={issue.severity} variant="inline" />
          {department && <span>· {department}</span>}
        </div>
        <div className="ml-auto flex items-center gap-(--space-3)">
          <Link
            href={`/assistant?seed=${encodeURIComponent(`Why is "${issue.title}" happening?`)}`}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            Ask about this issue
          </Link>
          <Link
            href={`/issues/${issue.id}`}
            className="text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
          >
            Open full page
          </Link>
        </div>
      </div>

      <h2
        id="issue-preview-title"
        className="text-(--color-text-primary) [font:var(--font-h1)]"
      >
        {issue.title}
      </h2>

      <IssueProperties
        issueId={issue.id}
        status={issue.status}
        owner={issue.assignee}
        members={members}
        currentUserId={currentUserId}
        canEdit={canEdit}
        closedNote={null}
        showClose={false}
        className="max-w-sm"
      />

      <KeyFacts facts={facts} />

      <div className="flex flex-col gap-(--space-2)">
        <p className="text-(length:--font-desktop-body-regular-size) leading-(--font-desktop-body-regular-line-height) text-(--color-text-secondary)">
          {issue.insight.summary}
        </p>
        <div className="flex flex-wrap items-center gap-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)]">
          <span>
            Drafted by OpsLens
            {evidenceCount === 1
              ? ' from the evidence row below'
              : evidenceCount > 1
                ? ` from the ${evidenceCount} evidence rows below`
                : ''}
          </span>
          <ConfidenceTag confidence={issue.insight.confidence} />
        </div>
      </div>

      {evidenceCount > 0 && (
        <section aria-labelledby="issue-preview-evidence">
          <h3
            id="issue-preview-evidence"
            className="pb-(--space-2) text-(--color-text-primary) [font:var(--font-h3)]"
          >
            Evidence
          </h3>
          <EvidencePanel variant="rows" evidence={issue.insight.evidence} />
        </section>
      )}

      <hr className="border-(--color-border-subtle)" />

      {issue.recommendation ? (
        <RecommendationCard
          variant="plain"
          recommendation={issue.recommendation}
        />
      ) : (
        <p className="text-(--color-text-tertiary) [font:var(--font-body)]">
          No suggested next step yet. OpsLens suggests one once there’s enough
          evidence behind this issue.
        </p>
      )}
    </article>
  );
}
