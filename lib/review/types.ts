import { privateImageUrlSchema } from "@/lib/privacy/image-types";
import { z } from "zod";
import { excerptSchema } from "@/lib/consultation/types";

export const shiftReviewDate = (date: string, offset: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
export function reviewRangeSchema(today: string) {
  return z
    .object({ from: z.iso.date(), to: z.iso.date() })
    .strict()
    .superRefine((range, ctx) => {
      if (
        range.from < "1900-01-01" ||
        range.from > range.to ||
        range.to > today ||
        Date.parse(range.to) - Date.parse(range.from) > 89 * 86_400_000
      ) {
        ctx.addIssue({
          code: "custom",
          message: "오늘까지의 날짜 중 시작일과 종료일을 최대 90일 범위로 선택해 주세요.",
        });
      }
    });
}
export const reviewDataSchema = z.object({
  accountId: z.string().min(1),
  from: z.iso.date(),
  to: z.iso.date(),
  today: z.iso.date(),
  urlExpiresAt: z.iso.datetime(),
  undatedProductCount: z.number().int().min(0).max(20),
  days: z
    .array(
      z.object({
        date: z.iso.date(),
        photo: z
          .object({
            thumbnailUrl: privateImageUrlSchema,
            deletionRequested: z.boolean().default(false),
            excerpt: excerptSchema,
          })
          .nullable(),
        feeling: excerptSchema.nullable(),
        starts: z.array(excerptSchema).max(20),
      }),
    )
    .max(90),
});
export type ReviewData = z.infer<typeof reviewDataSchema>;
export const initialReviewRange = (today: string) => ({
  from: shiftReviewDate(today, -13),
  to: today,
});
