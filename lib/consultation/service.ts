import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import { AuthError } from "@/lib/auth/response";
import { planSchema } from "@/lib/routine/types";
import { stateSchema, sourceKey, type Excerpt, type NoteMutation } from "./types";
import { productExcerpt, feelingExcerpt, snapshotExcerpt } from "./excerpts";

type Reader = Pick<
  Prisma.TransactionClient,
  "consultationNote" | "skincareRoutine" | "skincareRoutineDay" | "dailySnapshot"
>;
export async function readConsultation(userId: string, db: Reader = getPrisma()) {
  const row = await db.consultationNote.findUnique({ where: { userId } });
  return stateSchema.parse({ revision: row?.revision ?? 0, note: row?.content ?? null });
}
export async function consultationSources(
  userId: string,
  db: Reader = getPrisma(),
  refs?: Excerpt["ref"][],
): Promise<Excerpt[]> {
  const [routine, feelings, snapshots] = await Promise.all([
    db.skincareRoutine.findUnique({ where: { userId }, select: { plan: true } }),
    db.skincareRoutineDay.findMany({
      where: {
        userId,
        note: { not: "" },
        ...(refs
          ? {
              recordDate: {
                in: refs
                  .filter((r) => r.kind === "FEELING")
                  .map((r) => new Date(`${r.id}T00:00:00Z`)),
              },
            }
          : {}),
      },
      orderBy: { recordDate: "desc" },
      take: refs ? 20 : 30,
      select: { recordDate: true, note: true },
    }),
    db.dailySnapshot.findMany({
      where: {
        userId,
        ...(refs ? { id: { in: refs.filter((r) => r.kind === "SNAPSHOT").map((r) => r.id) } } : {}),
      },
      orderBy: { recordDate: "desc" },
      take: refs ? 20 : 30,
      select: { id: true, recordDate: true },
    }),
  ]);
  const plan = routine ? planSchema.parse(routine.plan) : null;
  return [
    ...(plan?.products
      .filter((p) => !refs || refs.some((r) => r.kind === "PRODUCT" && r.id === p.id))
      .map(productExcerpt) ?? []),
    ...feelings.map((f) => feelingExcerpt(f.recordDate.toISOString().slice(0, 10), f.note)),
    ...snapshots.map((s) => snapshotExcerpt(s.id, s.recordDate.toISOString().slice(0, 10))),
  ];
}
const sameExcerpt = (a: Excerpt, b: Excerpt) =>
  sourceKey(a) === sourceKey(b) && a.title === b.title && a.text === b.text;
export async function mutateConsultation(userId: string, mutation: NoteMutation) {
  await getPrisma().$transaction(async (tx) => {
    const lock = `consultation:${userId}`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))::text`;
    const current = await readConsultation(userId, tx);
    if (current.revision !== mutation.revision)
      throw new AuthError(
        409,
        "NOTE_CONFLICT",
        "다른 화면에서 노트가 바뀌었거나 앞선 요청이 저장됐을 수 있어요. 입력을 복사해 두고 저장된 노트를 다시 불러와 주세요.",
      );
    if (mutation.type === "save") {
      const added = mutation.note.excerpts.filter(
        (s) => !current.note?.excerpts.some((old) => sameExcerpt(old, s)),
      );
      if (added.length) {
        const candidates = await consultationSources(
          userId,
          tx,
          added.map((s) => s.ref),
        );
        for (const source of added) {
          const match = candidates.find((c) => sourceKey(c) === sourceKey(source));
          if (!match)
            throw new AuthError(
              404,
              "SOURCE_UNAVAILABLE",
              "선택한 기록을 내 기록에서 찾지 못했어요. 해당 항목을 빼고 다시 선택해 주세요.",
            );
          if (!sameExcerpt(match, source))
            throw new AuthError(
              409,
              "SOURCE_CHANGED",
              "선택한 기록이 바뀌었어요. 해당 항목을 빼고 기록을 다시 확인해 선택해 주세요.",
            );
        }
      }
    }
    await tx.consultationNote.upsert({
      where: { userId },
      create: {
        userId,
        revision: 1,
        content: mutation.type === "save" ? mutation.note : Prisma.DbNull,
      },
      update: {
        revision: { increment: 1 },
        content: mutation.type === "save" ? mutation.note : Prisma.DbNull,
      },
    });
  });
  return readConsultation(userId);
}
