import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import { AuthError } from "@/lib/auth/response";
import { retryPhotoDeletion, startPhotoDeletion } from "./service";
import type { PhotoScope, PhotoTarget } from "./types";

// Only already-confirmed, durable requests are processed here. The original
// scope and owner are rechecked under the service's transaction locks.
export async function processPhotoDeletionQueue(userId?: string) {
  const db = getPrisma();
  const jobs = await db.$queryRaw<{ id: string; userId: string }[]>(Prisma.sql`
    SELECT d.id, d.user_id AS "userId" FROM photo_deletions d
    WHERE d.completed_at IS NULL
      ${userId ? Prisma.sql`AND d.user_id = ${userId}` : Prisma.empty}
      AND NOT EXISTS (SELECT 1 FROM snapshot_upload_sessions u
        WHERE u.s3_key=d.s3_key AND u.expires_at > NOW()-INTERVAL '60 seconds')
      AND NOT EXISTS (SELECT 1 FROM image_upload_sessions u
        WHERE u.s3_key=d.s3_key AND u.expires_at > NOW()-INTERVAL '60 seconds')
      AND NOT EXISTS (SELECT 1 FROM diagnostic_sessions s
        JOIN image_upload_sessions u ON u.id=s.upload_session_id
        WHERE u.s3_key=d.s3_key AND s.status='ANALYSIS_PENDING'
          AND s.updated_at > NOW()-INTERVAL '60 seconds')
    ORDER BY d.created_at, d.id LIMIT ${userId ? 3 : 50}
  `);
  // Leave room for the final transaction's 30s bound within a 60s function.
  const deadline = Date.now() + 25000;
  let completed = 0,
    failed = 0;
  for (const job of jobs) {
    if (Date.now() >= deadline) break;
    try {
      await retryPhotoDeletion(job.userId, job.id);
      completed++;
    } catch (error) {
      // Keep the tombstone and exact requested scope on every failure. No
      // storage keys, identifiers or SDK messages are sent to the scheduler.
      if (!(error instanceof AuthError && error.code === "PHOTO_UPLOAD_STILL_VALID")) failed++;
    }
  }
  return { completed, failed };
}

export async function requestPhotoDeletion(
  userId: string,
  input:
    | { type: "retry"; jobId: string }
    | {
        type: "delete";
        target: PhotoTarget;
        scope: PhotoScope;
        confirmationToken: string;
      },
) {
  try {
    return input.type === "retry"
      ? await retryPhotoDeletion(userId, input.jobId)
      : await startPhotoDeletion(userId, input.target, input.scope, input.confirmationToken);
  } catch (error) {
    if (
      !(error instanceof AuthError) ||
      !["PHOTO_UPLOAD_STILL_VALID", "PHOTO_DELETION_INCOMPLETE"].includes(error.code)
    )
      throw error;
    const job = await getPrisma().photoDeletion.findFirst({
      where: {
        userId,
        completedAt: null,
        ...(input.type === "retry"
          ? { id: input.jobId }
          : {
              targetId: input.target.id,
              kind: input.target.kind,
              scope: input.scope,
            }),
      },
      select: { id: true },
    });
    if (!job) throw error;
    // Accepted is distinct from erased. Never report physical deletion until
    // the existing storage verification and DB transaction both succeed.
    return { accountId: userId, deleted: false as const, jobId: job.id, queued: true as const };
  }
}
