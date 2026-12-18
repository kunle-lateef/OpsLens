'use server';

import { start } from 'workflow/api';
import { RoleName } from '@prisma/client';
import { requireSession, hasMinimumRole } from '@/lib/authz';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import {
  createDataImportSchema,
  confirmMappingsSchema,
  importDecisionSchema,
} from '@/lib/validators/data-import';
import { ingestDataImportWorkflow, importDecisionHook } from '@/lib/workflows';
import { deleteBlob } from '@/lib/storage';
import { track } from '@/lib/analytics';
import { logger } from '@/lib/logger';
import { ok, err, type ActionResult } from '@/lib/result';
import { startNewCycleIfDue } from '@/lib/usage';
import { revalidatePath } from 'next/cache';

/**
 * Creates a DataImport and starts the ingestion workflow — see
 * api-route-scaffolder/SKILL.md's quota-enforcement pattern: reuse an
 * unchanged (checksum-matched) import before touching quota, and never
 * trigger the Workflow before the quota check passes.
 */
export async function createDataImport(
  input: unknown,
): Promise<ActionResult<{ dataImportId: string }>> {
  const session = await requireSession();
  const organizationId = session.user.organizationId;

  if (!hasMinimumRole(session.user.roleName, RoleName.Analyst)) {
    return err('FORBIDDEN', 'Viewers cannot start a data import.');
  }

  const limit = await rateLimit(`data-import:${organizationId}`, 10, 60_000);
  if (!limit.allowed) {
    return err(
      'RATE_LIMITED',
      'Too many imports started. Try again in a minute.',
    );
  }

  const parsed = createDataImportSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Please check the upload and try again.');
  }
  const { fileName, checksum, blobUrl } = parsed.data;

  const existing = await db.dataImport.findFirst({
    where: {
      organizationId,
      checksum,
      status: { in: ['Completed', 'PartiallyCompleted'] },
    },
    orderBy: { createdAt: 'desc' },
  });
  if (existing) {
    return ok({ dataImportId: existing.id });
  }

  const organization = await db.organization.findUniqueOrThrow({
    where: { id: organizationId },
  });
  // Checked here so a full month fails before the file is mapped, but only
  // counted when the user presses Import (startImport, UX audit item 6).
  // A new monthly cycle starts with the first import after the last ended.
  const usage = await startNewCycleIfDue(organization, new Date());
  if (usage.used >= usage.quota) {
    return err(
      'QUOTA_EXCEEDED',
      'This workspace has used all its imports for the current cycle.',
    );
  }

  const dataSource = await db.dataSource.upsert({
    where: { organizationId_name: { organizationId, name: 'CSV Uploads' } },
    create: {
      organizationId,
      name: 'CSV Uploads',
      type: 'CSV',
      status: 'active',
    },
    update: {},
  });

  try {
    const dataImport = await db.dataImport.create({
      data: {
        organizationId,
        dataSourceId: dataSource.id,
        fileName,
        fileUrl: blobUrl,
        checksum,
        status: 'Uploaded',
      },
    });

    await start(ingestDataImportWorkflow, [dataImport.id]);

    logger.info('data_import.started', {
      organizationId,
      dataImportId: dataImport.id,
    });
    track('dataset_uploaded', { organizationId, dataImportId: dataImport.id });

    revalidatePath('/data');
    return ok({ dataImportId: dataImport.id });
  } catch (error) {
    logger.error('data_import.start_failed', {
      organizationId,
      error: String(error),
    });
    return err(
      'IMPORT_FAILED',
      "We couldn't start processing this file. Please try again.",
    );
  }
}

export async function confirmMappings(
  input: unknown,
): Promise<ActionResult<null>> {
  const session = await requireSession();

  if (!hasMinimumRole(session.user.roleName, RoleName.Analyst)) {
    return err('FORBIDDEN', 'Viewers cannot confirm data mappings.');
  }

  const parsed = confirmMappingsSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Please review the mappings and try again.');
  }
  const { dataImportId, mappings } = parsed.data;

  const dataImport = await db.dataImport.findUnique({
    where: { id: dataImportId },
  });
  if (
    !dataImport ||
    dataImport.organizationId !== session.user.organizationId
  ) {
    return err('NOT_FOUND', 'Import not found.');
  }
  if (dataImport.status !== 'MappingPending') {
    return err(
      'INVALID_STATE',
      'This import is not waiting for a mapping confirmation.',
    );
  }

  await db.$transaction(
    mappings.map((mapping) =>
      db.dataMapping.update({
        where: { id: mapping.mappingId, dataImportId },
        data: {
          targetEntity: mapping.targetEntity,
          targetField: mapping.targetField,
          confirmedByUser: true,
        },
      }),
    ),
  );

  // Nothing is written yet: the import waits for the review (UX audit
  // item 6). The workflow stays on importDecisionHook until startImport or
  // cancelImport resumes it.
  await db.dataImport.update({
    where: { id: dataImportId },
    data: { status: 'ReadyToImport' },
  });

  track('mapping_completed', {
    organizationId: dataImport.organizationId,
    dataImportId,
  });

  revalidatePath(`/data/${dataImportId}`);
  return ok(null);
}

/** Loads an import of the caller's org that an Analyst may act on. */
async function importForDecision(input: unknown) {
  const session = await requireSession();
  if (!hasMinimumRole(session.user.roleName, RoleName.Analyst)) {
    return err('FORBIDDEN', 'Viewers cannot change a data import.');
  }
  const parsed = importDecisionSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Please reload the page and try again.');
  }
  const dataImport = await db.dataImport.findFirst({
    where: {
      id: parsed.data.dataImportId,
      organizationId: session.user.organizationId,
    },
  });
  if (!dataImport) return err('NOT_FOUND', 'Import not found.');
  return ok(dataImport);
}

/**
 * The review's "Import N rows": counts the import toward this month's
 * usage (decision 2 of UX audit item 6) and lets the workflow write.
 */
export async function startImport(input: unknown): Promise<ActionResult<null>> {
  const found = await importForDecision(input);
  if (!found.ok) return found;
  const dataImport = found.data;

  const organization = await db.organization.findUniqueOrThrow({
    where: { id: dataImport.organizationId },
  });
  const usage = await startNewCycleIfDue(organization, new Date());
  if (usage.used >= usage.quota) {
    return err(
      'QUOTA_EXCEEDED',
      'This workspace has used all its imports for the current cycle.',
    );
  }

  // Only one press counts: the status check and the usage count move
  // together, so a double click can't import or count twice.
  const started = await db.$transaction(async (tx) => {
    const moved = await tx.dataImport.updateMany({
      where: { id: dataImport.id, status: 'ReadyToImport' },
      data: { status: 'Processing' },
    });
    if (moved.count === 0) return false;
    await tx.organization.update({
      where: { id: dataImport.organizationId },
      data: { usageCount: { increment: 1 } },
    });
    return true;
  });
  if (!started) {
    return err('INVALID_STATE', 'This import is not waiting to be imported.');
  }

  try {
    await importDecisionHook.resume(dataImport.id, { action: 'import' });
  } catch (error) {
    logger.error('data_import.resume_failed', {
      dataImportId: dataImport.id,
      error: String(error),
    });
    await db.$transaction([
      db.dataImport.update({
        where: { id: dataImport.id },
        data: { status: 'ReadyToImport' },
      }),
      db.organization.update({
        where: { id: dataImport.organizationId },
        data: { usageCount: { decrement: 1 } },
      }),
    ]);
    return err('IMPORT_FAILED', 'The import couldn’t start. Try again.');
  }

  revalidatePath(`/data/${dataImport.id}`);
  revalidatePath('/data');
  return ok(null);
}

/** The review's "Back to columns": reopens the mapping, writes nothing. */
export async function backToMapping(
  input: unknown,
): Promise<ActionResult<null>> {
  const found = await importForDecision(input);
  if (!found.ok) return found;
  const moved = await db.dataImport.updateMany({
    where: { id: found.data.id, status: 'ReadyToImport' },
    data: { status: 'MappingPending' },
  });
  if (moved.count === 0) {
    return err('INVALID_STATE', 'This import can’t go back to mapping now.');
  }
  revalidatePath(`/data/${found.data.id}`);
  return ok(null);
}

/**
 * "Cancel import" on Map columns or Review: nothing was written, so the
 * file is deleted and the import doesn't count toward usage.
 */
export async function cancelImport(
  input: unknown,
): Promise<ActionResult<null>> {
  const found = await importForDecision(input);
  if (!found.ok) return found;
  const dataImport = found.data;

  const moved = await db.dataImport.updateMany({
    where: {
      id: dataImport.id,
      status: { in: ['MappingPending', 'ReadyToImport'] },
    },
    data: { status: 'Cancelled', completedAt: new Date() },
  });
  if (moved.count === 0) {
    return err('INVALID_STATE', 'This import can no longer be cancelled.');
  }

  try {
    await importDecisionHook.resume(dataImport.id, { action: 'cancel' });
  } catch (error) {
    // The run may be gone already; the import is cancelled either way.
    logger.warn('data_import.cancel_resume_failed', {
      dataImportId: dataImport.id,
      error: String(error),
    });
  }
  try {
    await deleteBlob(dataImport.fileUrl);
  } catch (error) {
    logger.warn('data_import.cancel_delete_failed', {
      dataImportId: dataImport.id,
      error: String(error),
    });
  }

  logger.info('data_import.cancelled', {
    organizationId: dataImport.organizationId,
    dataImportId: dataImport.id,
  });
  revalidatePath('/data');
  return ok(null);
}
