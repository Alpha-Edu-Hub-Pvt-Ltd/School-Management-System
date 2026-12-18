import { z } from 'zod';

/**
 * Validates the route `id` parameter for soft-archiving institutional records.
 * Explicitly bounds length to 36 characters before UUID parsing to reject oversized payloads.
 */
export const ArchiveRecordIdSchema = z
  .string()
  .trim()
  .max(36, 'Record ID exceeds maximum UUID length')
  .uuid('Valid record UUID is required');

export const ArchiveRecordParamsSchema = z.object({
  id: ArchiveRecordIdSchema,
});

/**
 * Optional JSON payload accepted by soft-archive DELETE handlers.
 * Uses strict object validation so unexpected fields (such as spoofed tenantId)
 * are rejected with HTTP 400 at the boundary.
 */
export const ArchiveRecordBodySchema = z
  .object({
    confirmName: z.string().trim().min(1).max(255).optional(),
  })
  .strict();

export type ArchiveRecordParams = z.infer<typeof ArchiveRecordParamsSchema>;
export type ArchiveRecordBody = z.infer<typeof ArchiveRecordBodySchema>;

/**
 * Case-sensitive exact confirmation match modeled on GitHub's delete-repository dialog.
 * Trims accidental outer whitespace on user input and requires an exact non-empty match
 * against the stored entity name.
 */
export function matchesDeleteConfirmation(typedValue: string, entityLabel: string): boolean {
  const expected = entityLabel.trim();
  if (!expected) return false;
  return typedValue.trim() === expected;
}
