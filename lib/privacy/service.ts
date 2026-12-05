import "server-only";
import { createHmac } from "node:crypto";
import { getPrisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { getAuthCookieSecret } from "@/lib/server-env";
import { AuthError } from "@/lib/auth/response";
import { deleteImageObjects, readPrivateImage } from "@/lib/storage/s3-vault";
import { isPhotoBlocked } from "./availability";
import { inventorySchema, type PhotoTarget, type PhotoScope } from "./types";
import { z } from "zod";
import { noteSchema } from "@/lib/consultation/types";

type DB = Prisma.TransactionClient;
const missing = () =>
  new AuthError(
    404,
    "PHOTO_NOT_FOUND",
    "내 사진에서 대상을 찾지 못했어요. 목록을 다시 확인해 주세요.",
  );
export function checkPrivacyAccount(userId: string, expectedAccountId: string) {
  if (userId !== expectedAccountId)
    throw new AuthError(
      409,
      "PRIVACY_ACCOUNT_CHANGED",
      "로그인 계정이 바뀌었어요. 페이지를 새로고침해 주세요.",
    );
}
async function source(db: DB, userId: string, target: PhotoTarget) {
  if (target.kind === "SNAPSHOT") {
    const row = await db.dailySnapshot.findFirst({ where: { id: target.id, userId } });
    if (!row) throw missing();
    return {
      key: row.s3Key,
      date: row.recordDate.toISOString().slice(0, 10),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
  const row =
    target.kind === "DIAGNOSTIC_UPLOAD"
      ? await db.imageUploadSession.findFirst({ where: { id: target.id, userId } })
      : await db.snapshotUploadSession.findFirst({ where: { id: target.id, userId } });
  if (!row) throw missing();
  return {
    key: row.s3Key,
    date: row.createdAt.toISOString().slice(0, 10),
    updatedAt: "updatedAt" in row ? row.updatedAt.toISOString() : row.createdAt.toISOString(),
  };
}
async function references(db: DB, userId: string, key: string) {
  const [uploads, snapshotUploads, snapshots] = await Promise.all([
    db.imageUploadSession.findMany({ where: { s3Key: key } }),
    db.snapshotUploadSession.findMany({ where: { s3Key: key } }),
    db.dailySnapshot.findMany({ where: { s3Key: key } }),
  ]);
  if ([...uploads, ...snapshotUploads, ...snapshots].some((row) => row.userId !== userId))
    throw new AuthError(
      409,
      "PHOTO_OWNERSHIP_CONFLICT",
      "사진 연결 정보의 소유권을 확인해야 해요. 삭제를 시작하지 않았어요.",
    );
  const diagnostics = await db.diagnosticSession.findMany({
    where: { uploadSessionId: { in: uploads.map((u) => u.id) } },
    select: {
      id: true,
      userId: true,
      status: true,
      updatedAt: true,
      report: { select: { id: true } },
    },
  });
  if (diagnostics.some((d) => d.userId !== userId))
    throw new AuthError(
      409,
      "PHOTO_OWNERSHIP_CONFLICT",
      "다른 소유자의 기록과 연결되어 있어 삭제를 진행하지 않았어요.",
    );
  const foreignMilestones = await db.snapshotMilestoneReport.count({
    where: {
      userId: { not: userId },
      OR: [
        { startSnapshotId: { in: snapshots.map((s) => s.id) } },
        { achievedSnapshotId: { in: snapshots.map((s) => s.id) } },
      ],
    },
  });
  if (foreignMilestones)
    throw new AuthError(
      409,
      "PHOTO_OWNERSHIP_CONFLICT",
      "다른 계정의 리포트와 연결되어 있어 삭제를 진행하지 않았어요.",
    );
  const milestoneReports = await db.snapshotMilestoneReport.count({
    where: {
      userId,
      OR: [
        { startSnapshotId: { in: snapshots.map((s) => s.id) } },
        { achievedSnapshotId: { in: snapshots.map((s) => s.id) } },
      ],
    },
  });
  const latest = Math.max(
    0,
    ...[...uploads, ...snapshotUploads].map((u) => u.expiresAt.getTime() + 60_000),
    ...diagnostics
      .filter((d) => d.status === "ANALYSIS_PENDING")
      .map((d) => d.updatedAt.getTime() + 60_000),
  );
  return {
    uploads,
    snapshotUploads,
    snapshots,
    diagnostics,
    milestoneReports,
    retryAfter: latest > Date.now() ? new Date(latest).toISOString() : null,
  };
}
async function preview(db: DB, userId: string, target: PhotoTarget, scope: PhotoScope) {
  const selected = await source(db, userId, target);
  const refs = await references(db, userId, selected.key);
  const note = await db.consultationNote.findUnique({
    where: { userId },
    select: { content: true },
  });
  const ids = new Set(refs.snapshots.map((s) => s.id));
  const copiedNoteItems = note
    ? noteSchema
        .parse(note.content)
        .excerpts.filter((e) => e.ref.kind === "SNAPSHOT" && ids.has(e.ref.id)).length
    : 0;
  const data = {
    accountId: userId,
    target,
    scope,
    date: selected.date,
    linkedRecords: refs.snapshots.length + refs.diagnostics.length,
    milestoneReports: refs.milestoneReports,
    copiedNoteItems,
    retryAfter: refs.retryAfter,
  };
  const confirmationToken = createHmac("sha256", getAuthCookieSecret())
    .update(
      JSON.stringify({
        ...data,
        key: selected.key,
        updatedAt: selected.updatedAt,
        diagnostics: refs.diagnostics.map((d) => [d.id, d.updatedAt.toISOString()]),
      }),
    )
    .digest("hex");
  return { data: { ...data, confirmationToken }, key: selected.key, refs };
}
export async function previewPhoto(userId: string, target: PhotoTarget, scope: PhotoScope) {
  return (await getPrisma().$transaction((tx) => preview(tx, userId, target, scope))).data;
}
export async function photoInventory(
  userId: string,
  kind: PhotoTarget["kind"],
  cursor: string | null,
) {
  const db = getPrisma();
  // ID keyset pagination never accepts another owner's anchor or an object key.
  if (cursor) await source(db, userId, { kind, id: cursor });
  const where = { userId, ...(cursor ? { id: { gt: cursor } } : {}) };
  const rows =
    kind === "SNAPSHOT"
      ? await db.dailySnapshot.findMany({ where, orderBy: { id: "asc" }, take: 21 })
      : kind === "DIAGNOSTIC_UPLOAD"
        ? await db.imageUploadSession.findMany({ where, orderBy: { id: "asc" }, take: 21 })
        : await db.snapshotUploadSession.findMany({ where, orderBy: { id: "asc" }, take: 21 });
  const jobs = await db.photoDeletion.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
  const byKey = new Map(jobs.map((j) => [j.s3Key, j]));
  const pendingKeys = jobs.filter((j) => !j.completedAt).map((j) => j.s3Key);
  const [uploadWaits, snapshotWaits] = await Promise.all([
    db.imageUploadSession.findMany({
      where: { s3Key: { in: pendingKeys } },
      select: { s3Key: true, expiresAt: true },
    }),
    db.snapshotUploadSession.findMany({
      where: { s3Key: { in: pendingKeys } },
      select: { s3Key: true, expiresAt: true },
    }),
  ]);
  const readyAt = new Map<string, number>();
  for (const upload of [...uploadWaits, ...snapshotWaits]) {
    readyAt.set(
      upload.s3Key,
      Math.max(readyAt.get(upload.s3Key) ?? 0, upload.expiresAt.getTime() + 60000),
    );
  }
  return inventorySchema.parse({
    accountId: userId,
    kind,
    items: rows.slice(0, 20).map((r) => ({
      target: { kind, id: r.id },
      date: ("recordDate" in r ? r.recordDate : r.createdAt).toISOString().slice(0, 10),
      photoState: byKey.get(r.s3Key)
        ? byKey.get(r.s3Key)?.completedAt
          ? "DELETED"
          : "BLOCKED"
        : "AVAILABLE",
    })),
    nextCursor: rows.length > 20 ? rows[19].id : null,
    jobs: jobs
      .filter((j) => !j.completedAt)
      .map((j) => ({
        id: j.id,
        kind: j.kind,
        scope: j.scope,
        requestedAt: j.createdAt.toISOString(),
        targetId: j.targetId,
        retryAfter:
          (readyAt.get(j.s3Key) ?? 0) > Date.now()
            ? new Date(readyAt.get(j.s3Key)!).toISOString()
            : null,
      })),
  });
}
export async function startPhotoDeletion(
  userId: string,
  target: PhotoTarget,
  scope: PhotoScope,
  confirmationToken: string,
) {
  // Commit the visibility tombstone BEFORE any external work. It survives an
  // S3 partial failure or a later DB rollback and cannot be undone by clients.
  const job = await getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id=${userId} FOR UPDATE`;
    const current = await preview(tx, userId, target, scope);
    if (current.data.confirmationToken !== confirmationToken)
      throw new AuthError(
        409,
        "PHOTO_SCOPE_CHANGED",
        "사진 연결 정보가 바뀌었어요. 삭제 범위를 다시 확인해 주세요.",
      );
    const old = await tx.photoDeletion.findUnique({ where: { s3Key: current.key } });
    if (old && old.userId !== userId) throw missing();
    if (old && !old.completedAt)
      throw new AuthError(
        409,
        "PHOTO_DELETION_PENDING",
        "이미 삭제를 요청했어요. 대기 중인 삭제에서 같은 범위로 다시 시도해 주세요.",
      );
    if (old && old.scope === scope) return old;
    if (old && old.scope === "PHOTO_AND_RECORD") throw missing();
    return tx.photoDeletion.upsert({
      where: { s3Key: current.key },
      create: { userId, kind: target.kind, targetId: target.id, s3Key: current.key, scope },
      update: { scope, kind: target.kind, targetId: target.id, completedAt: null },
    });
  });
  return retryPhotoDeletion(userId, job.id);
}
export async function retryPhotoDeletion(userId: string, jobId: string) {
  try {
    return await getPrisma().$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id=${userId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM photo_deletions WHERE id=${jobId} FOR UPDATE`;
        const job = await tx.photoDeletion.findFirst({ where: { id: jobId, userId } });
        if (!job) throw missing();
        if (job.completedAt) return { accountId: userId, deleted: true as const, jobId: job.id };
        const refs = await references(tx, userId, job.s3Key);
        if (refs.retryAfter)
          throw new AuthError(
            409,
            "PHOTO_UPLOAD_STILL_VALID",
            "업로드 링크나 진행 중인 분석이 아직 유효해요. 사진 표시는 차단했으며 잠시 후 대기 중인 삭제에서 다시 시도해 주세요.",
          );
        await deleteImageObjects([job.s3Key], AbortSignal.timeout(15000));
        await tx.imageUploadSession.updateMany({
          where: { userId, s3Key: job.s3Key },
          data: { status: "FAILED" },
        });
        await tx.snapshotUploadSession.updateMany({
          where: { userId, s3Key: job.s3Key },
          data: { status: "FAILED" },
        });
        if (job.scope === "PHOTO_AND_RECORD") {
          const diagnosticIds = refs.diagnostics.map((d) => d.id),
            reportIds = refs.diagnostics.flatMap((d) => (d.report ? [d.report.id] : []));
          await tx.affiliateClickLog.deleteMany({ where: { reportId: { in: reportIds } } });
          await tx.aiInferenceAuditLog.deleteMany({ where: { sessionId: { in: diagnosticIds } } });
          await tx.diagnosticSession.deleteMany({ where: { id: { in: diagnosticIds }, userId } });
          await tx.dailySnapshot.deleteMany({ where: { userId, s3Key: job.s3Key } });
          await tx.imageUploadSession.deleteMany({ where: { userId, s3Key: job.s3Key } });
          await tx.snapshotUploadSession.deleteMany({ where: { userId, s3Key: job.s3Key } });
        }
        await tx.photoDeletion.update({ where: { id: job.id }, data: { completedAt: new Date() } });
        return { accountId: userId, deleted: true as const, jobId: job.id };
      },
      { timeout: 30000, maxWait: 5000 },
    );
  } catch (error) {
    if (error instanceof AuthError) throw error;
    console.error("[photo-privacy] Deletion incomplete; visibility remains blocked");
    throw new AuthError(
      503,
      "PHOTO_DELETION_INCOMPLETE",
      "삭제가 완료되지 않았어요. 일부 파일은 이미 지워졌을 수 있어요. 사진 표시는 계속 차단하고 있으며 대기 중인 삭제에서 다시 시도해 주세요.",
    );
  }
}
export async function privateSnapshotImage(userId: string, id: string) {
  if (!z.uuid().safeParse(id).success) throw missing();
  const row = await getPrisma().dailySnapshot.findFirst({
    where: { id, userId },
    select: { s3Key: true },
  });
  if (!row) throw missing();
  if (await isPhotoBlocked(row.s3Key))
    throw new AuthError(410, "PHOTO_DELETION_REQUESTED", "삭제를 요청한 사진은 다시 열 수 없어요.");
  const image = await readPrivateImage(row.s3Key);
  if (await isPhotoBlocked(row.s3Key))
    throw new AuthError(410, "PHOTO_DELETION_REQUESTED", "삭제를 요청한 사진은 다시 열 수 없어요.");
  return image;
}
