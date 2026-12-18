import { z } from 'zod';

import { TARGET_FIELDS, targetKey } from '@/lib/data-import/target-fields';

export const createDataImportSchema = z.object({
  fileName: z.string().trim().min(1).max(500),
  checksum: z.string().trim().min(1),
  blobUrl: z.string().url(),
});

const KNOWN_TARGETS = new Set(
  TARGET_FIELDS.map((target) => targetKey(target.entity, target.field)),
);

// A column either maps to one of TARGET_FIELDS or isn't imported (both
// null). Anything else came from a tampered request, not the form.
const mappingSchema = z
  .object({
    mappingId: z.string().min(1),
    targetEntity: z.string().nullable(),
    targetField: z.string().nullable(),
  })
  .refine(
    ({ targetEntity, targetField }) =>
      (targetEntity === null && targetField === null) ||
      (targetEntity !== null &&
        targetField !== null &&
        KNOWN_TARGETS.has(targetKey(targetEntity, targetField))),
    { message: 'Unknown mapping target.' },
  );

export const confirmMappingsSchema = z.object({
  dataImportId: z.string().min(1),
  mappings: z.array(mappingSchema).min(1),
});

/** The review step's buttons: Import, Back to columns and Cancel import. */
export const importDecisionSchema = z.object({
  dataImportId: z.string().min(1).max(64),
});
