import { AnswerCoverage } from '@/components/assistant/AnswerCoverage';
import { AskView } from '@/components/assistant/AskView';
import { starterQuestions } from '@/lib/assistant';
import { getSession } from '@/lib/auth';
import { formatFileTime } from '@/lib/data-sources';
import { getSourceSummaries } from '@/lib/data-sources-data';
import { db } from '@/lib/db';

// Ask (Figma "10 · AI Assistant"). ?seed=<question> lets another page open
// it with a question pre-filled (the "Ask about this" links on Issue Detail
// and the issue preview) — pre-filled only, never sent on the user's behalf.
const getOrgTimeZone = (organizationId: string) =>
  db.organization
    .findUnique({ where: { id: organizationId }, select: { timezone: true } })
    .then((o) => o?.timezone ?? 'UTC');

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ seed?: string }>;
}) {
  const { seed } = await searchParams;
  const session = await getSession();
  const organizationId = session!.user.organizationId;
  const now = new Date();

  const [organization, sources, topIssues] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { name: true, timezone: true },
    }),
    getOrgTimeZone(organizationId).then((tz) =>
      getSourceSummaries(organizationId, now, tz),
    ),
    db.issue.findMany({
      where: { organizationId, status: { notIn: ['Resolved', 'Dismissed'] } },
      orderBy: { priorityScore: 'desc' },
      take: 3,
      select: { title: true },
    }),
  ]);

  const fileTimes = new Map<string, string>();
  for (const source of sources) {
    if (source.latestFile) {
      fileTimes.set(
        source.latestFile.id,
        formatFileTime(
          source.latestFile.importedAt,
          now,
          organization.timezone ?? 'UTC',
        ),
      );
    }
  }

  return (
    <AskView
      organizationName={organization.name}
      starterQuestions={starterQuestions(topIssues.map((i) => i.title))}
      initialQuestion={seed?.slice(0, 1000)}
      coverage={<AnswerCoverage sources={sources} fileTimes={fileTimes} />}
    />
  );
}
