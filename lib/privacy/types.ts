import { z } from "zod";
export const photoKinds = {
  SNAPSHOT: "일일 피부 기록 사진",
  DIAGNOSTIC_UPLOAD: "문진·분석용 업로드 사진",
  SNAPSHOT_UPLOAD: "일일 기록용 업로드 사진",
} as const;
export const kindSchema = z.enum(["SNAPSHOT", "DIAGNOSTIC_UPLOAD", "SNAPSHOT_UPLOAD"]);
export const targetSchema = z.object({ kind: kindSchema, id: z.string().min(1).max(100) }).strict();
export const scopeSchema = z.enum(["PHOTO_ONLY", "PHOTO_AND_RECORD"]);
export const selectionSchema = z
  .object({ expectedAccountId: z.string().min(1), target: targetSchema, scope: scopeSchema })
  .strict();
export const previewSchema = z.object({
  accountId: z.string(),
  target: targetSchema,
  scope: scopeSchema,
  date: z.string(),
  linkedRecords: z.number().int(),
  milestoneReports: z.number().int(),
  copiedNoteItems: z.number().int(),
  retryAfter: z.string().nullable(),
  confirmationToken: z.string(),
});
export type PhotoTarget = z.infer<typeof targetSchema>;
export type PhotoScope = z.infer<typeof scopeSchema>;
export type PhotoPreview = z.infer<typeof previewSchema>;
export const deleteInputSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("process"), expectedAccountId: z.string().min(1) }).strict(),
  selectionSchema
    .extend({
      type: z.literal("delete"),
      confirmationToken: z.string().length(64),
      confirmedScope: z.literal(true),
    })
    .strict(),
  z
    .object({
      type: z.literal("retry"),
      expectedAccountId: z.string().min(1),
      jobId: z.uuid(),
      confirmedScope: z.literal(true),
    })
    .strict(),
]);
export const inventorySchema = z.object({
  accountId: z.string(),
  kind: kindSchema,
  items: z.array(
    z.object({
      target: targetSchema,
      date: z.string(),
      photoState: z.enum(["AVAILABLE", "BLOCKED", "DELETED"]),
    }),
  ),
  nextCursor: z.string().nullable(),
  jobs: z.array(
    z.object({
      id: z.uuid(),
      targetId: z.string(),
      kind: kindSchema,
      scope: scopeSchema,
      requestedAt: z.string(),
      retryAfter: z.string().nullable().optional(),
    }),
  ),
});
export type Inventory = z.infer<typeof inventorySchema>;
