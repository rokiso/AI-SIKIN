import "server-only";
import { getPrisma } from "@/lib/prisma";
import { AuthError } from "@/lib/auth/response";
import { getKstDate } from "@/lib/dashboard/date";
import { planSchema } from "@/lib/routine/types";
import { snapshotImageUrl } from "@/lib/privacy/availability";
import { productExcerpt, feelingExcerpt, snapshotExcerpt } from "@/lib/consultation/excerpts";
import { reviewRangeSchema, shiftReviewDate, type ReviewData } from "./types";

export async function readSkinReview(
  userId: string,
  input: unknown,
  now = new Date(),
): Promise<ReviewData> {
  const today = getKstDate(now);
  const parsed = reviewRangeSchema(today).safeParse(input);
  if (!parsed.success)
    throw new AuthError(
      400,
      "INVALID_REVIEW_RANGE",
      "오늘까지의 날짜 중 시작일과 종료일을 최대 90일 범위로 선택해 주세요.",
    );
  const { from, to } = parsed.data;
  const recordDate = { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) };
  const db = getPrisma();
  const [routine, feelings, photos] = await Promise.all([
    db.skincareRoutine.findUnique({ where: { userId }, select: { plan: true } }),
    db.skincareRoutineDay.findMany({
      where: { userId, recordDate },
      orderBy: { recordDate: "asc" },
      take: 90,
      select: { recordDate: true, note: true },
    }),
    db.dailySnapshot.findMany({
      where: { userId, recordDate },
      orderBy: { recordDate: "asc" },
      take: 90,
      select: { id: true, recordDate: true, s3Key: true },
    }),
  ]);
  const products = routine ? planSchema.parse(routine.plan).products : [];
  const images = new Map(
    await Promise.all(
      photos.map(async (photo) => {
        let thumbnailUrl: string | null = null;
        let deletionRequested = false;
        try {
          thumbnailUrl = await snapshotImageUrl(photo.id, photo.s3Key);
          deletionRequested = thumbnailUrl === null;
        } catch {
          console.error("[skin-review] Private photo link unavailable");
        }
        const date = photo.recordDate.toISOString().slice(0, 10);
        return [
          date,
          { thumbnailUrl, deletionRequested, excerpt: snapshotExcerpt(photo.id, date) },
        ] as const;
      }),
    ),
  );
  const notes = new Map(
    feelings
      .filter((f) => f.note.trim())
      .map((f) => [f.recordDate.toISOString().slice(0, 10), f.note]),
  );
  const days: ReviewData["days"] = [];
  for (let date = from; date <= to; date = shiftReviewDate(date, 1)) {
    const note = notes.get(date);
    days.push({
      date,
      photo: images.get(date) ?? null,
      feeling: note ? feelingExcerpt(date, note) : null,
      starts: products.filter((p) => p.startedOn === date).map(productExcerpt),
    });
  }
  return {
    accountId: userId,
    from,
    to,
    today,
    days,
    undatedProductCount: products.filter((p) => !p.startedOn).length,
    urlExpiresAt: new Date(now.getTime() + 300_000).toISOString(),
  };
}
