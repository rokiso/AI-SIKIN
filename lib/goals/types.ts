import { z } from "zod";

export const goalExamples = [
  "세안 후 당김 살펴보기",
  "외출 전 자외선 차단제 사용법 확인하기",
  "새 제품을 한꺼번에 추가하지 않기",
] as const;
export const goalStatuses = { ACTIVE: "진행 중", PAUSED: "잠시 쉬기", FINISHED: "마무리" } as const;
export const goalInputSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    reviewOn: z.iso
      .date()
      .refine((date) => date >= "1900-01-01")
      .nullable(),
    note: z.string().trim().max(300),
    status: z.enum(["ACTIVE", "PAUSED", "FINISHED"]),
  })
  .strict();
export const goalSchema = goalInputSchema.extend({ id: z.uuid() });
export const goalsSchema = z
  .array(goalSchema)
  .max(3)
  .refine(
    (goals) => new Set(goals.map((g) => g.id)).size === goals.length,
    "같은 목표를 중복으로 저장할 수 없어요.",
  );
export type SkinGoal = z.infer<typeof goalSchema>;
export type GoalInput = z.infer<typeof goalInputSchema>;
export const goalStateSchema = z.object({
  accountId: z.string().min(1),
  revision: z.number().int().nonnegative(),
  goals: goalsSchema,
});
export type GoalState = z.infer<typeof goalStateSchema>;
export const goalMutationSchema = z
  .object({
    expectedAccountId: z.string().min(1),
    revision: z.number().int().min(0).max(2147483646),
    type: z.enum(["save", "import"]),
    goals: goalsSchema,
  })
  .strict();
export type GoalMutation = z.infer<typeof goalMutationSchema>;
export const goalActivitySchema = z.object({
  accountId: z.string().min(1),
  today: z.iso.date(),
  morningChecked: z.boolean(),
  eveningChecked: z.boolean(),
  snapshotRecorded: z.boolean(),
});
export type GoalActivity = z.infer<typeof goalActivitySchema>;
