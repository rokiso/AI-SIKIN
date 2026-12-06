import "server-only";
import { createHash } from "node:crypto";
import { getPrisma } from "@/lib/prisma";
import { AuthError } from "@/lib/auth/response";
import { CSAT_DELAY_MS, CSAT_DEFER_MS, type CsatAction, type CsatEligibility } from "./csat-types";

const firstReportQuery = (userId: string) => ({
  where: { session: { userId, status: "COMPLETED" as const } },
  orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  select: { id: true, createdAt: true },
});

export async function checkCsatEligibility(
  userId: string,
  now = new Date(),
): Promise<CsatEligibility> {
  const db = getPrisma();
  const [report, survey] = await db.$transaction(
    [
      db.diagnosticReport.findFirst(firstReportQuery(userId)),
      db.csatSurvey.findUnique({
        where: { userId },
        select: { status: true, dismissedUntil: true },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  const days = report
    ? Math.max(0, Math.floor((now.getTime() - report.createdAt.getTime()) / 86400000))
    : 0;
  let reason: Extract<CsatEligibility, { isEligible: false }>["reason"] | undefined;
  if (survey?.status === "COMPLETED" || survey?.status === "DISMISSED_PERMANENT")
    reason = survey.status;
  else if (!report) reason = "NO_REPORT";
  else if (now.getTime() - report.createdAt.getTime() < CSAT_DELAY_MS) reason = "NOT_YET_DUE";
  else if (survey?.dismissedUntil && survey.dismissedUntil > now) reason = "DEFERRED";
  if (reason || !report)
    return {
      isEligible: false,
      reason: reason ?? "NO_REPORT",
      firstReportId: null,
      daysSinceDiagnosis: days,
    };
  return {
    isEligible: true,
    firstReportId: report.id,
    firstDiagnosedAt: report.createdAt.toISOString(),
    daysSinceDiagnosis: days,
  };
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export async function recordCsatAction(userId: string, input: CsatAction, clock?: Date) {
  return getPrisma().$transaction(async (tx) => {
    const lock = `csat:${userId}`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))::text`;
    const now = clock ?? new Date();
    const first = await tx.diagnosticReport.findFirst(firstReportQuery(userId));
    if (!first || first.id !== input.firstReportId)
      throw new AuthError(
        403,
        "UNAUTHORIZED_REPORT_TARGET",
        "처음 받은 본인 결과의 설문인지 확인해 주세요. 화면을 다시 열어 주세요.",
      );
    if (now.getTime() - first.createdAt.getTime() < CSAT_DELAY_MS)
      throw new AuthError(
        409,
        "CSAT_NOT_YET_DUE",
        "첫 결과를 받은 지 14일이 지나면 의견을 남길 수 있어요.",
      );
    const row = await tx.csatSurvey.findUnique({ where: { userId } });
    const { idempotencyKey, ...payload } = input;
    const keyDigest = idempotencyKey ? digest(idempotencyKey) : null;
    const payloadDigest = digest(JSON.stringify(payload));
    if (row && keyDigest) {
      const receipt = await tx.csatActionReceipt.findUnique({
        where: { surveyId_keyDigest: { surveyId: row.id, keyDigest } },
      });
      if (receipt) {
        if (receipt.payloadDigest !== payloadDigest)
          throw new AuthError(
            409,
            "CSAT_REQUEST_CONFLICT",
            "같은 요청의 내용이 달라졌어요. 화면을 다시 열어 확인해 주세요.",
          );
        return {
          surveyId: row.id,
          status: receipt.status,
          processedAt: receipt.processedAt.toISOString(),
        };
      }
    }
    if (row?.status === "COMPLETED" || row?.status === "DISMISSED_PERMANENT")
      throw new AuthError(
        409,
        "CSAT_ALREADY_FINISHED",
        "이미 의견을 남겼거나 다시 보지 않기를 선택했어요. 화면을 닫아도 괜찮아요.",
      );
    if (row?.dismissedUntil && row.dismissedUntil > now)
      throw new AuthError(
        409,
        "CSAT_DEFERRED",
        "다음에 하기를 선택했어요. 24시간이 지난 뒤 다시 확인해 주세요.",
      );
    const status =
      input.action === "SUBMIT"
        ? "COMPLETED"
        : input.action === "DISMISS_PERMANENT"
          ? "DISMISSED_PERMANENT"
          : "DISMISSED_TEMPORARY";
    const data = {
      firstReportId: first.id,
      status,
      rating: input.action === "SUBMIT" ? input.rating : null,
      satisfiedCategory: input.action === "SUBMIT" ? (input.satisfiedCategory ?? null) : null,
      feedbackComment: input.action === "SUBMIT" ? input.feedbackComment || null : null,
      dismissedUntil:
        status === "DISMISSED_TEMPORARY" ? new Date(now.getTime() + CSAT_DEFER_MS) : null,
      updatedAt: now,
    } as const;
    const saved = await tx.csatSurvey.upsert({
      where: { userId },
      create: { userId, ...data, createdAt: now },
      update: data,
    });
    if (keyDigest)
      await tx.csatActionReceipt.create({
        data: { surveyId: saved.id, keyDigest, payloadDigest, status, processedAt: now },
      });
    return { surveyId: saved.id, status, processedAt: now.toISOString() };
  });
}
