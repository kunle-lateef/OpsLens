import { RoleName } from '@prisma/client';
import { z } from 'zod';

import { INDUSTRIES } from '@/lib/settings';

const isTimeZone = (value: string) => {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  industry: z.enum(INDUSTRIES),
  timezone: z.string().trim().min(1).max(64).refine(isTimeZone),
  weeklyReportEnabled: z.boolean(),
});

const memberRole = z.nativeEnum(RoleName).refine((role) => role !== 'Owner');

export const changeMemberRoleSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  role: memberRole,
});

export const removeMemberSchema = z.object({
  userId: z.string().trim().min(1).max(64),
});

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  role: memberRole,
});

export const revokeInvitationSchema = z.object({
  invitationId: z.string().trim().min(1).max(64),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(1).max(200),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(200),
});
