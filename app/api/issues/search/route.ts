import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/auth';
import { searchIssues } from '@/lib/issue-search';
import { logger } from '@/lib/logger';

// Backs the search dialog's Issues group (components/dashboard/
// CommandPalette.tsx). ?q= is matched against the words inside each issue,
// on the server and within the signed-in organization only — see
// lib/issue-search.ts. No AI is involved.
export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const q = request.nextUrl.searchParams.get('q') ?? '';
  try {
    const issues = await searchIssues(session.user.organizationId, q);
    return NextResponse.json({ issues });
  } catch (error) {
    logger.error('issues_search.failed', {
      organizationId: session.user.organizationId,
      error: String(error),
    });
    return NextResponse.json(
      { error: 'Could not search issues.' },
      { status: 500 },
    );
  }
}
