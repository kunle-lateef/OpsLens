import { RoleName } from '@prisma/client';

import { db } from '@/lib/db';
import { USER_STATUS } from '@/lib/settings';

export type AssignableMember = { id: string; name: string };

/**
 * Who an issue can be given to: active members of the organization who can
 * act on issues (Analyst and up). Viewers can't change an issue, so giving
 * them one would leave it stuck. Scoped by organization in the query.
 */
export async function getAssignableMembers(
  organizationId: string,
): Promise<AssignableMember[]> {
  return db.user.findMany({
    where: {
      organizationId,
      status: USER_STATUS.active,
      role: { name: { not: RoleName.Viewer } },
    },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
}
