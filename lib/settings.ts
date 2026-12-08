// Settings rules — pure, so they're testable and shared by the Settings
// pages, their server actions and lib/auth.ts. Kept free of lib/authz.ts
// (which imports lib/auth.ts) so lib/auth.ts can import this without a cycle.

import { RoleName } from '@prisma/client';

/**
 * User.status values. The data model names "active / deactivated"
 * (db-migration-runner/SKILL.md's User model); removing a member
 * deactivates them rather than deleting the row, because their audit
 * history, decisions and questions point at it.
 */
export const USER_STATUS = {
  active: 'active',
  deactivated: 'deactivated',
} as const;

/** Most to least privileged — the order Members lists roles in. */
export const ROLE_ORDER: RoleName[] = [
  RoleName.Owner,
  RoleName.Admin,
  RoleName.Manager,
  RoleName.Analyst,
  RoleName.Viewer,
];

/**
 * What each role can do, in words. Must match the checks the app actually
 * makes (hasMinimumRole calls in app/**\/actions.ts and isAdmin below) —
 * today Manager and Analyst can do the same things, and the copy says so
 * rather than implying a difference that isn't enforced.
 */
export const ROLE_SUMMARY: Record<RoleName, string> = {
  Owner: 'Everything, including workspace settings and members',
  Admin: 'Everything except changing or removing the Owner',
  Manager:
    'Upload data, change issue status, decide on suggested next steps and generate reports',
  Analyst: 'The same as Manager for now',
  Viewer: 'Read only — can still ask the AI Assistant',
};

/** Owners and Admins manage the workspace and its members. */
export function isAdmin(role: RoleName): boolean {
  return role === RoleName.Owner || role === RoleName.Admin;
}

/**
 * Roles an admin can give someone. Never Owner: handing over ownership is
 * a separate, deliberate step this app doesn't offer yet.
 */
export function assignableRoles(actorRole: RoleName): RoleName[] {
  return isAdmin(actorRole) ? ROLE_ORDER.filter((r) => r !== 'Owner') : [];
}

/**
 * Whether `actor` may change `target`'s role or remove them: an admin
 * acting on someone else who isn't the Owner.
 */
export function canManageMember(
  actor: { id: string; role: RoleName },
  target: { id: string; role: RoleName },
): boolean {
  return (
    isAdmin(actor.role) && actor.id !== target.id && target.role !== 'Owner'
  );
}

/** Industries a workspace can pick — OpsLens's MVP covers these only. */
export const INDUSTRIES = [
  'E-commerce and logistics',
  'E-commerce',
  'Logistics',
] as const;
