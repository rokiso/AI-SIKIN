import "server-only";
import { randomUUID } from "node:crypto";
import { getPrisma } from "@/lib/prisma";
import { AuthError } from "@/lib/auth/response";
import { readRoutine } from "@/lib/routine/service";
import { goalStateSchema, goalMutationSchema, goalsSchema, type GoalMutation } from "./types";

export async function readGoals(userId: string) {
  const row = await getPrisma().skincareGoals.findUnique({ where: { userId } });
  return goalStateSchema.parse({
    accountId: userId,
    revision: row?.revision ?? 0,
    goals: row?.goals ?? [],
  });
}
export async function goalActivity(userId: string) {
  const routine = await readRoutine(userId);
  return {
    accountId: userId,
    today: routine.today,
    morningChecked: routine.day.amUsed.length > 0,
    eveningChecked: routine.day.pmUsed.length > 0,
    snapshotRecorded: routine.snapshotRecorded,
  };
}
export async function saveGoals(userId: string, input: GoalMutation) {
  const mutation = goalMutationSchema.parse(input);
  if (mutation.expectedAccountId !== userId)
    throw new AuthError(
      409,
      "GOAL_ACCOUNT_CHANGED",
      "로그인 계정이 바뀌었어요. 새로고침 후 현재 계정을 확인해 주세요.",
    );
  await getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`goals:${userId}`},0))::text`;
    const current = await tx.skincareGoals.findUnique({ where: { userId } });
    if ((current?.revision ?? 0) !== mutation.revision)
      throw new AuthError(
        409,
        "GOALS_CONFLICT",
        "다른 화면에서 목표가 바뀌었거나 앞선 저장이 완료됐을 수 있어요. 입력을 복사해 두고 계정 목표를 다시 불러와 주세요.",
      );
    if (mutation.type === "import" && current && goalsSchema.parse(current.goals).length)
      throw new AuthError(
        409,
        "GOALS_NOT_EMPTY",
        "계정에 목표가 있어 체험 내용으로 덮어쓰지 않았어요.",
      );
    const goals =
      mutation.type === "import"
        ? mutation.goals.map((goal) => ({ ...goal, id: randomUUID() }))
        : mutation.goals;
    await tx.skincareGoals.upsert({
      where: { userId },
      create: { userId, goals, revision: 1 },
      update: { goals, revision: { increment: 1 } },
    });
  });
  return readGoals(userId);
}
