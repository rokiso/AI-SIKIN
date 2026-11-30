import "server-only";
import { randomUUID } from "node:crypto";
import { getPrisma } from "@/lib/prisma";
import { getKstDate, getKstRecordDate } from "@/lib/dashboard/date";
import {
  applyRoutineCommand,
  daySchema,
  emptyDay,
  emptyPlan,
  planSchema,
  routineDataSchema,
  RoutineRuleError,
  type RoutineCommand,
} from "./types";

export async function readRoutine(userId: string, now = new Date()) {
  const recordDate = getKstRecordDate(now);
  const [row, day, notes, snapshot] = await getPrisma().$transaction(
    [
      getPrisma().skincareRoutine.findUnique({ where: { userId } }),
      getPrisma().skincareRoutineDay.findUnique({
        where: { userId_recordDate: { userId, recordDate } },
      }),
      getPrisma().skincareRoutineDay.findMany({
        where: { userId, note: { not: "" } },
        orderBy: { recordDate: "desc" },
        take: 7,
        select: { recordDate: true, note: true },
      }),
      getPrisma().dailySnapshot.findUnique({
        where: { uq_user_daily_snapshot: { userId, recordDate } },
        select: { id: true },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const plan = row ? planSchema.parse(row.plan) : emptyPlan();
  const currentDay = day
    ? daySchema.parse({ amUsed: day.amUsed, pmUsed: day.pmUsed, note: day.note })
    : emptyDay();
  currentDay.amUsed = currentDay.amUsed.filter((id) => plan.am.includes(id));
  currentDay.pmUsed = currentDay.pmUsed.filter((id) => plan.pm.includes(id));
  return routineDataSchema.parse({
    plan,
    revision: row?.revision ?? 0,
    today: getKstDate(now),
    day: currentDay,
    recentNotes: notes.map((note) => ({
      date: note.recordDate.toISOString().slice(0, 10),
      note: note.note,
    })),
    snapshotRecorded: Boolean(snapshot),
  });
}

export async function mutateRoutine(
  userId: string,
  revision: number,
  command: RoutineCommand,
  now = new Date(),
) {
  const recordDate = getKstRecordDate(now);
  await getPrisma().$transaction(async (tx) => {
    const lock = `routine:${userId}`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))::text`;
    // One private row serializes commands for this owner; revision also rejects stale tabs/retries.
    const row = await tx.skincareRoutine.upsert({
      where: { userId },
      create: { userId, plan: emptyPlan() },
      update: {},
    });
    if (row.revision !== revision)
      throw new RoutineRuleError(
        409,
        "ROUTINE_CONFLICT",
        "다른 화면에서 루틴이 바뀌었거나 앞선 요청이 저장됐을 수 있어요. 다시 불러와 확인해 주세요.",
      );
    const savedDay = await tx.skincareRoutineDay.findUnique({
      where: { userId_recordDate: { userId, recordDate } },
    });
    const day = savedDay
      ? daySchema.parse({ amUsed: savedDay.amUsed, pmUsed: savedDay.pmUsed, note: savedDay.note })
      : emptyDay();
    const next = applyRoutineCommand(
      planSchema.parse(row.plan),
      day,
      command,
      getKstDate(now),
      randomUUID,
    );
    const changed = await tx.skincareRoutine.updateMany({
      where: { userId, revision },
      data: { plan: next.plan, revision: { increment: 1 } },
    });
    if (changed.count !== 1)
      throw new RoutineRuleError(
        409,
        "ROUTINE_CONFLICT",
        "루틴 변경이 겹쳤어요. 다시 불러와 확인해 주세요.",
      );
    if (savedDay || command.type === "check" || command.type === "note") {
      await tx.skincareRoutineDay.upsert({
        where: { userId_recordDate: { userId, recordDate } },
        create: { userId, recordDate, ...next.day },
        update: next.day,
      });
    }
  });
  return readRoutine(userId, now);
}
