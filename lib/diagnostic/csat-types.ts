import { z } from "zod";

export const CSAT_DELAY_MS = 14 * 24 * 60 * 60 * 1000;
export const CSAT_DEFER_MS = 24 * 60 * 60 * 1000;
export const csatCategories = {
  PRODUCT_RECOMMENDATION: "화장품 성분 안내",
  PROCEDURE_GUIDE: "시술·가격 가이드",
  SKIN_TYPE_ACCURACY: "피부 타입 설명",
  OTHER: "그 밖의 도움",
} as const;
const target = {
  firstReportId: z.uuid(),
  idempotencyKey: z
    .string()
    .min(8)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
};
export const csatActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      ...target,
      action: z.literal("SUBMIT"),
      rating: z.number().int().min(1).max(5),
      satisfiedCategory: z
        .enum(
          Object.keys(csatCategories) as [
            keyof typeof csatCategories,
            ...(keyof typeof csatCategories)[],
          ],
        )
        .optional(),
      feedbackComment: z.string().trim().max(100).optional(),
      idempotencyKey: target.idempotencyKey.unwrap(),
    })
    .strict(),
  z.object({ ...target, action: z.literal("DISMISS_PERMANENT") }).strict(),
  z.object({ ...target, action: z.literal("DISMISS_TEMPORARY") }).strict(),
]);
export type CsatAction = z.infer<typeof csatActionSchema>;
export const csatEligibilitySchema = z.discriminatedUnion("isEligible", [
  z.object({
    isEligible: z.literal(true),
    firstReportId: z.uuid(),
    firstDiagnosedAt: z.iso.datetime(),
    daysSinceDiagnosis: z.number().int().min(14),
  }),
  z.object({
    isEligible: z.literal(false),
    reason: z.enum(["NO_REPORT", "NOT_YET_DUE", "COMPLETED", "DISMISSED_PERMANENT", "DEFERRED"]),
    firstReportId: z.null(),
    daysSinceDiagnosis: z.number().int().nonnegative(),
  }),
]);
export type CsatEligibility = z.infer<typeof csatEligibilitySchema>;
export const csatResultSchema = z.object({
  surveyId: z.uuid(),
  status: z.enum(["COMPLETED", "DISMISSED_TEMPORARY", "DISMISSED_PERMANENT"]),
  processedAt: z.iso.datetime(),
});
