import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ jar: new Map<string, string>(), erase: vi.fn(), read: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.jar.has(name) ? { value: state.jar.get(name) } : undefined),
  }),
}));
vi.mock("@/lib/storage/s3-vault", () => ({
  deleteImageObjects: state.erase,
  readPrivateImage: state.read,
}));
import { getPrisma } from "@/lib/prisma";
import { assertLocalDevelopmentDatabase } from "@/lib/database-development";
import { getDatabaseUrl } from "@/lib/server-env";
import {
  photoInventory,
  previewPhoto,
  startPhotoDeletion,
  retryPhotoDeletion,
  privateSnapshotImage,
} from "@/lib/privacy/service";
import { isPhotoBlocked, snapshotImageUrl, assertPhotoAvailable } from "@/lib/privacy/availability";
import { readSkinReview } from "@/lib/review/service";
import { snapshotView } from "@/lib/snapshot/service";
import { GET, POST } from "@/app/api/v1/privacy/photos/route";
import { POST as PREVIEW } from "@/app/api/v1/privacy/photos/preview/route";
import { GET as IMAGE } from "@/app/api/v1/privacy/photos/[id]/image/route";
import { GET as CONSENT } from "@/app/api/v1/privacy/consent/route";
import { snapshotExcerpt } from "@/lib/consultation/excerpts";
import { processPhotoDeletionQueue, requestPhotoDeletion } from "@/lib/privacy/deletion-queue";
const db = getPrisma(),
  users: string[] = [];
beforeAll(() => assertLocalDevelopmentDatabase(getDatabaseUrl()));
beforeEach(() => {
  state.erase.mockReset();
  state.erase.mockResolvedValue(1);
  state.read.mockReset();
  state.read.mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]), contentType: "image/jpeg" });
});
afterEach(async () => {
  state.jar.clear();
  await db.$executeRawUnsafe("DROP TRIGGER IF EXISTS privacy_failure_test ON photo_deletions");
  await db.$executeRawUnsafe("DROP FUNCTION IF EXISTS privacy_failure_test()");
  await db.user.deleteMany({ where: { id: { in: users } } });
  users.length = 0;
});
afterAll(() => db.$disconnect());
async function account(nickname = "개인정보 합성 계정") {
  const row = await db.user.create({ data: { nickname } });
  users.push(row.id);
  return row.id;
}
async function login(userId: string, expired = false) {
  const token = randomBytes(32).toString("hex");
  await db.authSession.create({
    data: {
      userId,
      sessionToken: token,
      expiresAt: new Date(Date.now() + (expired ? -60000 : 600000)),
    },
  });
  state.jar.set("app_session_token", token);
}
async function photo(userId: string, date = "2026-12-01") {
  return db.dailySnapshot.create({
    data: {
      userId,
      recordDate: new Date(date + "T00:00:00Z"),
      s3Key: `daily-snapshots/snp-${randomUUID()}.jpg`,
      feedbackComment: "관리 안내",
    },
  });
}
function req(body?: unknown, path = "", origin = "https://miruvia.test") {
  return new Request(`https://miruvia.test/api/v1/privacy/photos${path}`, {
    method: body ? "POST" : "GET",
    headers: { origin, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
const target = (id: string) => ({ kind: "SNAPSHOT" as const, id });
describe("privacy deletion with a durable visibility tombstone", () => {
  it("accepts one request during a valid PUT, then automatically deletes only the owner's confirmed scope", async () => {
    const owner = await account(),
      other = await account();
    const row = await photo(owner),
      foreign = await photo(other);
    const upload = await db.snapshotUploadSession.create({
      data: {
        id: "snp-" + randomUUID(),
        userId: owner,
        s3Key: row.s3Key,
        mimeType: "image/jpeg",
        fileSizeBytes: 100000,
        recordDate: row.recordDate,
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    const p = await previewPhoto(owner, target(row.id), "PHOTO_AND_RECORD");
    await login(owner);
    const response = await POST(
      req({
        type: "delete",
        expectedAccountId: owner,
        target: target(row.id),
        scope: "PHOTO_AND_RECORD",
        confirmationToken: p.confirmationToken,
        confirmedScope: true,
      }),
    );
    expect(response.status).toBe(202);
    expect((await response.json()).data.deleted).toBe(false);
    expect(await isPhotoBlocked(row.s3Key)).toBe(true);
    expect((await photoInventory(owner, "SNAPSHOT", null)).jobs[0].retryAfter).not.toBeNull();
    expect(await processPhotoDeletionQueue(owner)).toEqual({ completed: 0, failed: 0 });
    expect(state.erase).not.toHaveBeenCalled();
    await db.snapshotUploadSession.update({
      where: { id: upload.id },
      data: { expiresAt: new Date(Date.now() - 61000) },
    });
    expect(await processPhotoDeletionQueue(other)).toEqual({ completed: 0, failed: 0 });
    expect(await processPhotoDeletionQueue(owner)).toEqual({ completed: 1, failed: 0 });
    expect(await db.dailySnapshot.findUnique({ where: { id: row.id } })).toBeNull();
    expect(await db.dailySnapshot.findUnique({ where: { id: foreign.id } })).not.toBeNull();
    expect(await processPhotoDeletionQueue(owner)).toEqual({ completed: 0, failed: 0 });
    expect(state.erase).toHaveBeenCalledTimes(1);
  });
  it("scheduled processing retries an S3 failure and preserves a photo-only scope and unrelated unrequested photos", async () => {
    const owner = await account(),
      row = await photo(owner),
      untouched = await photo(owner, "2026-12-02");
    const p = await previewPhoto(owner, target(row.id), "PHOTO_ONLY");
    state.erase.mockRejectedValueOnce(new Error("synthetic storage failure"));
    const receipt = await requestPhotoDeletion(owner, {
      type: "delete",
      target: target(row.id),
      scope: "PHOTO_ONLY",
      confirmationToken: p.confirmationToken,
    });
    expect(receipt.deleted).toBe(false);
    expect(await isPhotoBlocked(row.s3Key)).toBe(true);
    expect(await processPhotoDeletionQueue()).toEqual({ completed: 1, failed: 0 });
    const saved = await db.photoDeletion.findFirstOrThrow({ where: { userId: owner } });
    expect(saved.completedAt).not.toBeNull();
    expect(saved.scope).toBe("PHOTO_ONLY");
    expect(await db.dailySnapshot.count({ where: { id: { in: [row.id, untouched.id] } } })).toBe(2);
  });
  it("lists only owned metadata with live image authorization and no keys or signed URLs", async () => {
    const owner = await account(),
      other = await account(),
      own = await photo(owner),
      foreign = await photo(other);
    await login(owner);
    const response = await GET(req(undefined, "?kind=SNAPSHOT"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.text();
    expect(body).toContain(own.id);
    expect(body).not.toContain(foreign.id);
    expect(body).not.toMatch(/s3Key|daily-snapshots|X-Amz|feedbackComment/);
    expect((await photoInventory(owner, "SNAPSHOT", null)).items).toHaveLength(1);
    const image = await IMAGE(req(), { params: Promise.resolve({ id: own.id }) });
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/jpeg");
    expect(image.headers.get("cache-control")).toContain("no-store");
    expect((await IMAGE(req(), { params: Promise.resolve({ id: foreign.id }) })).status).toBe(404);
    expect(state.read).toHaveBeenCalledTimes(1);
  });
  it("requires exact selected owner and scope confirmation before changing storage", async () => {
    const owner = await account(),
      other = await account(),
      row = await photo(owner);
    await login(owner);
    const input = { expectedAccountId: owner, target: target(row.id), scope: "PHOTO_ONLY" };
    const preview = await PREVIEW(req(input));
    expect(preview.status).toBe(200);
    expect((await preview.json()).data.linkedRecords).toBe(1);
    expect(await db.photoDeletion.count({ where: { userId: owner } })).toBe(0);
    expect(
      (
        await POST(
          req({
            ...input,
            type: "delete",
            confirmedScope: false,
            confirmationToken: "a".repeat(64),
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await POST(
          req({
            ...input,
            type: "delete",
            confirmedScope: true,
            confirmationToken: "a".repeat(64),
          }),
        )
      ).status,
    ).toBe(409);
    expect((await PREVIEW(req({ ...input, expectedAccountId: other }))).status).toBe(409);
    await login(other);
    expect((await PREVIEW(req({ ...input, expectedAccountId: other }))).status).toBe(404);
    expect(state.erase).not.toHaveBeenCalled();
  });
  it("deletes only the original, leaves the date/feedback/routine and copied note untouched, and allows a later explicit record deletion", async () => {
    const owner = await account(),
      row = await photo(owner);
    await db.skincareRoutine.create({
      data: { userId: owner, plan: { products: [], am: [], pm: [] } },
    });
    await db.skincareRoutineDay.create({
      data: {
        userId: owner,
        recordDate: row.recordDate,
        note: "별도 느낌 메모",
        amUsed: [],
        pmUsed: [],
      },
    });
    const note = {
      fields: { onset: "", circumstances: "", changes: "", questions: "별도 질문" },
      excerpts: [snapshotExcerpt(row.id, "2026-12-01")],
    };
    await db.consultationNote.create({ data: { userId: owner, content: note } });
    let preview = await previewPhoto(owner, target(row.id), "PHOTO_ONLY");
    expect(preview.copiedNoteItems).toBe(1);
    await startPhotoDeletion(owner, target(row.id), "PHOTO_ONLY", preview.confirmationToken);
    expect(await db.dailySnapshot.count({ where: { id: row.id } })).toBe(1);
    expect(await isPhotoBlocked(row.s3Key)).toBe(true);
    expect(await snapshotImageUrl(row.id, row.s3Key)).toBeNull();
    expect((await snapshotView(row)).viewUrl).toBeNull();
    await expect(assertPhotoAvailable(row.s3Key)).rejects.toThrow();
    await expect(privateSnapshotImage(owner, row.id)).rejects.toMatchObject({ status: 410 });
    const review = await readSkinReview(owner, { from: "2026-12-01", to: "2026-12-01" });
    expect(review.days[0].photo?.thumbnailUrl).toBeNull();
    expect(review.days[0].feeling?.text).toContain("별도 느낌");
    preview = await previewPhoto(owner, target(row.id), "PHOTO_AND_RECORD");
    await startPhotoDeletion(owner, target(row.id), "PHOTO_AND_RECORD", preview.confirmationToken);
    expect(await db.dailySnapshot.count({ where: { id: row.id } })).toBe(0);
    expect(
      (await db.consultationNote.findUniqueOrThrow({ where: { userId: owner } })).content,
    ).toEqual(note);
    expect(await db.skincareRoutineDay.count({ where: { userId: owner } })).toBe(1);
  });
  it("keeps the photo hidden through partial storage failures and retries only the same immutable target", async () => {
    const owner = await account(),
      other = await account(),
      row = await photo(owner);
    const foreign = await photo(other);
    state.erase.mockRejectedValueOnce(new Error("private storage details"));
    const preview = await previewPhoto(owner, target(row.id), "PHOTO_ONLY");
    await expect(
      startPhotoDeletion(owner, target(row.id), "PHOTO_ONLY", preview.confirmationToken),
    ).rejects.toMatchObject({ status: 503, code: "PHOTO_DELETION_INCOMPLETE" });
    const job = await db.photoDeletion.findUniqueOrThrow({ where: { s3Key: row.s3Key } });
    expect(job.completedAt).toBeNull();
    expect(await isPhotoBlocked(row.s3Key)).toBe(true);
    await expect(retryPhotoDeletion(other, job.id)).rejects.toMatchObject({ status: 404 });
    expect(state.erase).toHaveBeenCalledTimes(1);
    await retryPhotoDeletion(owner, job.id);
    await retryPhotoDeletion(owner, job.id);
    expect(state.erase).toHaveBeenCalledTimes(2);
    expect(state.erase.mock.calls.map((c) => c[0])).toEqual([[row.s3Key], [row.s3Key]]);
    expect(await isPhotoBlocked(foreign.s3Key)).toBe(false);
  });
  it("survives a DB completion rollback after successful storage erasure", async () => {
    const owner = await account("privacy-failure-fixture"),
      row = await photo(owner);
    const preview = await previewPhoto(owner, target(row.id), "PHOTO_AND_RECORD");
    await db.$executeRawUnsafe(
      `CREATE FUNCTION privacy_failure_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.completed_at IS NOT NULL AND EXISTS (SELECT 1 FROM users WHERE id=NEW.user_id AND nickname='privacy-failure-fixture') THEN RAISE EXCEPTION 'synthetic completion rollback'; END IF; RETURN NEW; END $$`,
    );
    await db.$executeRawUnsafe(
      "CREATE TRIGGER privacy_failure_test BEFORE UPDATE ON photo_deletions FOR EACH ROW EXECUTE FUNCTION privacy_failure_test()",
    );
    await expect(
      startPhotoDeletion(owner, target(row.id), "PHOTO_AND_RECORD", preview.confirmationToken),
    ).rejects.toMatchObject({ status: 503 });
    const job = await db.photoDeletion.findUniqueOrThrow({ where: { s3Key: row.s3Key } });
    expect(job.completedAt).toBeNull();
    expect(await db.dailySnapshot.count({ where: { id: row.id } })).toBe(1);
    await expect(privateSnapshotImage(owner, row.id)).rejects.toMatchObject({ status: 410 });
    expect(state.read).not.toHaveBeenCalled();
    await db.$executeRawUnsafe("DROP TRIGGER privacy_failure_test ON photo_deletions");
    await retryPhotoDeletion(owner, job.id);
    expect(await db.dailySnapshot.count({ where: { id: row.id } })).toBe(0);
    expect(
      (await db.photoDeletion.findUniqueOrThrow({ where: { id: job.id } })).completedAt,
    ).not.toBeNull();
  });
  it("blocks recent PUT URLs and foreign shared keys before external deletion", async () => {
    const owner = await account(),
      other = await account(),
      row = await photo(owner);
    await db.snapshotUploadSession.create({
      data: {
        id: "snp-" + randomUUID(),
        userId: owner,
        s3Key: row.s3Key,
        mimeType: "image/jpeg",
        fileSizeBytes: 100000,
        recordDate: row.recordDate,
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    const p = await previewPhoto(owner, target(row.id), "PHOTO_ONLY");
    expect(p.retryAfter).not.toBeNull();
    await expect(
      startPhotoDeletion(owner, target(row.id), "PHOTO_ONLY", p.confirmationToken),
    ).rejects.toMatchObject({ status: 409, code: "PHOTO_UPLOAD_STILL_VALID" });
    expect(await isPhotoBlocked(row.s3Key)).toBe(true);
    expect(state.erase).not.toHaveBeenCalled();
    const otherPhoto = await photo(owner, "2026-12-02");
    await db.dailySnapshot.create({
      data: {
        userId: other,
        recordDate: new Date("2026-12-02T00:00:00Z"),
        s3Key: otherPhoto.s3Key,
        feedbackComment: "다른 계정",
      },
    });
    await expect(
      previewPhoto(owner, target(otherPhoto.id), "PHOTO_AND_RECORD"),
    ).rejects.toMatchObject({ code: "PHOTO_OWNERSHIP_CONFLICT" });
    expect(await isPhotoBlocked(otherPhoto.s3Key)).toBe(false);
  });
  it("deletes diagnostic upload records and reports only in the explicitly broader scope", async () => {
    const owner = await account(),
      id = randomUUID();
    const upload = await db.imageUploadSession.create({
      data: {
        userId: owner,
        s3Key: `raw-faces/${id}.jpg`,
        mimeType: "image/jpeg",
        fileSizeBytes: 100000,
        expiresAt: new Date(0),
        status: "UPLOADED",
      },
    });
    const session = await db.diagnosticSession.create({
      data: {
        userId: owner,
        uploadSessionId: upload.id,
        status: "COMPLETED",
        surveyAnswers: {},
        axisScores: {},
        report: {
          create: {
            baumannType: "OSNW",
            oilinessScore: 1,
            sensitivityScore: 1,
            pigmentationScore: 1,
            elasticityScore: 1,
            summaryText: "원본과 별도 결과",
            aiAuditMetadata: {},
          },
        },
      },
    });
    const selected = { kind: "DIAGNOSTIC_UPLOAD" as const, id: upload.id };
    let p = await previewPhoto(owner, selected, "PHOTO_ONLY");
    await startPhotoDeletion(owner, selected, "PHOTO_ONLY", p.confirmationToken);
    expect(await db.diagnosticSession.count({ where: { id: session.id } })).toBe(1);
    p = await previewPhoto(owner, selected, "PHOTO_AND_RECORD");
    expect(p.linkedRecords).toBe(1);
    await startPhotoDeletion(owner, selected, "PHOTO_AND_RECORD", p.confirmationToken);
    expect(await db.diagnosticSession.count({ where: { id: session.id } })).toBe(0);
    expect(await db.imageUploadSession.count({ where: { id: upload.id } })).toBe(0);
  });
  it("rejects expired sessions, selectors and cross-origin writes and retains no photo bytes after logout", async () => {
    const owner = await account(),
      row = await photo(owner);
    expect((await GET(req(undefined, "?kind=SNAPSHOT"))).status).toBe(401);
    await login(owner);
    expect((await GET(req(undefined, "?kind=SNAPSHOT&userId=other"))).status).toBe(400);
    expect((await GET(req(undefined, "?kind=SNAPSHOT&kind=SNAPSHOT"))).status).toBe(400);
    expect(
      (
        await PREVIEW(
          req(
            { expectedAccountId: owner, target: target(row.id), scope: "PHOTO_ONLY" },
            "",
            "https://foreign.invalid",
          ),
        )
      ).status,
    ).toBe(403);
    expect((await CONSENT(req(undefined, "?userId=other"))).status).toBe(400);
    await login(owner, true);
    expect((await GET(req(undefined, "?kind=SNAPSHOT"))).status).toBe(401);
    expect((await IMAGE(req(), { params: Promise.resolve({ id: row.id }) })).status).toBe(401);
    expect(state.read).not.toHaveBeenCalled();
  });
  it("paginates owned targets without allowing a foreign anchor and cascades private jobs on account removal", async () => {
    const owner = await account(),
      other = await account();
    const rows = await Promise.all(
      Array.from({ length: 22 }, (_, i) =>
        photo(owner, `2026-11-${String(i + 1).padStart(2, "0")}`),
      ),
    );
    const foreign = await photo(other);
    const first = await photoInventory(owner, "SNAPSHOT", null);
    expect(first.items).toHaveLength(20);
    const next = await photoInventory(owner, "SNAPSHOT", first.nextCursor);
    expect(next.items).toHaveLength(2);
    await expect(photoInventory(owner, "SNAPSHOT", foreign.id)).rejects.toMatchObject({
      status: 404,
    });
    const p = await previewPhoto(owner, target(rows[0].id), "PHOTO_ONLY");
    await startPhotoDeletion(owner, target(rows[0].id), "PHOTO_ONLY", p.confirmationToken);
    await db.user.delete({ where: { id: owner } });
    expect(await db.photoDeletion.count({ where: { userId: owner } })).toBe(0);
  });
});
