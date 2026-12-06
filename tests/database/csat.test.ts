import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
  }),
}));
import { getPrisma } from "@/lib/prisma";
import { assertLocalDevelopmentDatabase } from "@/lib/database-development";
import { getDatabaseUrl } from "@/lib/server-env";
import { checkCsatEligibility, recordCsatAction } from "@/lib/diagnostic/csat-service";
import { CSAT_DELAY_MS, CSAT_DEFER_MS, type CsatAction } from "@/lib/diagnostic/csat-types";
import { GET } from "@/app/api/v1/diagnostics/csat/eligibility/route";
import { POST } from "@/app/api/v1/diagnostics/csat/responses/route";
const db = getPrisma(),
  users: string[] = [];
beforeAll(() => assertLocalDevelopmentDatabase(getDatabaseUrl()));
afterEach(async () => {
  jar.clear();
  vi.unstubAllEnvs();
  await db.user.deleteMany({ where: { id: { in: users } } });
  users.length = 0;
});
afterAll(() => db.$disconnect());
async function account() {
  const user = await db.user.create({ data: { nickname: "CSAT 합성 회원" } });
  users.push(user.id);
  return user.id;
}
async function report(
  userId: string,
  createdAt = new Date(Date.now() - CSAT_DELAY_MS - 60000),
  status: "COMPLETED" | "FAILED" = "COMPLETED",
) {
  const row = await db.diagnosticSession.create({
    data: {
      userId,
      status,
      surveyAnswers: {},
      axisScores: {},
      createdAt: new Date(0),
      report: {
        create: {
          createdAt,
          baumannType: "OSNW",
          oilinessScore: 50,
          sensitivityScore: 50,
          pigmentationScore: 50,
          elasticityScore: 50,
          summaryText: "합성 문진 결과",
          aiAuditMetadata: {},
        },
      },
    },
    include: { report: true },
  });
  if (!row.report) throw new Error("Missing local report");
  return row.report;
}
async function login(userId: string, expired = false) {
  const token = randomBytes(32).toString("hex");
  await db.authSession.create({
    data: {
      userId,
      sessionToken: token,
      expiresAt: new Date(Date.now() + (expired ? -1000 : 600000)),
    },
  });
  jar.set("app_session_token", token);
}
function req(body?: unknown, suffix = "", origin = "https://miruvia.test") {
  return new Request(
    `https://miruvia.test/api/v1/diagnostics/csat/${body ? "responses" : "eligibility"}${suffix}`,
    {
      method: body ? "POST" : "GET",
      headers: { origin, "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
}
const submit = (id: string): Extract<CsatAction, { action: "SUBMIT" }> => ({
  action: "SUBMIT",
  firstReportId: id,
  rating: 4,
  feedbackComment: "설명이 보기 편해요",
  satisfiedCategory: "PRODUCT_RECOMMENDATION",
  idempotencyKey: randomUUID(),
});
describe("member CSAT boundaries and durable actions", () => {
  it("uses the first completed REPORT time, with exact 336-hour UTC boundary; read creates no rows", async () => {
    const owner = await account(),
      now = new Date("2026-12-06T12:00:00Z");
    expect(await checkCsatEligibility(owner, now)).toMatchObject({
      isEligible: false,
      reason: "NO_REPORT",
    });
    await report(owner, new Date(0), "FAILED");
    const first = await report(owner, new Date(now.getTime() - CSAT_DELAY_MS));
    await report(owner, now);
    expect(await checkCsatEligibility(owner, new Date(now.getTime() - 1))).toMatchObject({
      isEligible: false,
      reason: "NOT_YET_DUE",
    });
    expect(await checkCsatEligibility(owner, now)).toMatchObject({
      isEligible: true,
      firstReportId: first.id,
      daysSinceDiagnosis: 14,
    });
    expect(await db.csatSurvey.count({ where: { userId: owner } })).toBe(0);
    await expect(
      recordCsatAction(owner, submit(first.id), new Date(now.getTime() - 1)),
    ).rejects.toMatchObject({ status: 409, code: "CSAT_NOT_YET_DUE" });
  });
  it("requires live member sessions, rejects cross-origin, selectors, foreign/later reports and invalid payloads", async () => {
    const owner = await account(),
      other = await account(),
      first = await report(owner),
      foreign = await report(other);
    expect((await GET(req())).status).toBe(401);
    expect((await POST(req(submit(first.id)))).status).toBe(401);
    await login(owner, true);
    expect((await GET(req())).status).toBe(401);
    await login(owner);
    expect((await GET(req(undefined, "?userId=other"))).status).toBe(400);
    expect((await POST(req(submit(first.id), "", "https://evil.invalid"))).status).toBe(403);
    expect((await POST(req(submit(foreign.id)))).status).toBe(403);
    const later = await report(owner, new Date());
    expect((await POST(req(submit(later.id)))).status).toBe(403);
    for (const invalid of [
      { rating: 0 },
      { rating: 6 },
      { rating: 1.5 },
      { feedbackComment: "가".repeat(101) },
      { userId: other },
      { satisfiedCategory: "FAKE" },
      { idempotencyKey: "" },
    ])
      expect((await POST(req({ ...submit(first.id), ...invalid }))).status).toBe(400);
    expect(await db.csatSurvey.count({ where: { userId: { in: [owner, other] } } })).toBe(0);
  });
  it("serializes duplicate submits, replays the same result and rejects changed payload/key conflicts", async () => {
    const owner = await account(),
      first = await report(owner),
      payload = submit(first.id);
    const results = await Promise.all([
      recordCsatAction(owner, payload),
      recordCsatAction(owner, payload),
    ]);
    expect(results[1]).toEqual(results[0]);
    expect(await db.csatSurvey.count({ where: { userId: owner } })).toBe(1);
    const saved = await db.csatSurvey.findUniqueOrThrow({ where: { userId: owner } });
    expect(saved).toMatchObject({
      rating: 4,
      feedbackComment: "설명이 보기 편해요",
      status: "COMPLETED",
    });
    expect(await checkCsatEligibility(owner)).toMatchObject({
      isEligible: false,
      reason: "COMPLETED",
    });
    await expect(recordCsatAction(owner, { ...payload, rating: 5 })).rejects.toMatchObject({
      code: "CSAT_REQUEST_CONFLICT",
    });
    await expect(
      recordCsatAction(owner, { action: "DISMISS_PERMANENT", firstReportId: first.id }),
    ).rejects.toMatchObject({ code: "CSAT_ALREADY_FINISHED" });
    await db.diagnosticSession.delete({ where: { id: first.sessionId } });
    await report(owner);
    expect(await checkCsatEligibility(owner)).toMatchObject({
      isEligible: false,
      reason: "COMPLETED",
    });
    await db.user.delete({ where: { id: owner } });
    expect(await db.csatSurvey.count({ where: { id: saved.id } })).toBe(0);
    expect(await db.csatActionReceipt.count({ where: { surveyId: saved.id } })).toBe(0);
  });
  it("defers for exactly 24h; old retries do not extend a later deferral; permanent dismissal is terminal", async () => {
    const owner = await account(),
      first = await report(owner),
      now = new Date();
    const a: CsatAction = {
      action: "DISMISS_TEMPORARY",
      firstReportId: first.id,
      idempotencyKey: randomUUID(),
    };
    const original = await recordCsatAction(owner, a, now);
    expect(
      await checkCsatEligibility(owner, new Date(now.getTime() + CSAT_DEFER_MS - 1)),
    ).toMatchObject({ reason: "DEFERRED" });
    const due = new Date(now.getTime() + CSAT_DEFER_MS);
    expect(await checkCsatEligibility(owner, due)).toMatchObject({ isEligible: true });
    await recordCsatAction(owner, { ...a, idempotencyKey: randomUUID() }, due);
    const before = await db.csatSurvey.findUniqueOrThrow({ where: { userId: owner } });
    expect(await recordCsatAction(owner, a, new Date(due.getTime() + 1))).toEqual(original);
    expect(
      (await db.csatSurvey.findUniqueOrThrow({ where: { userId: owner } })).dismissedUntil,
    ).toEqual(before.dismissedUntil);
    await recordCsatAction(
      owner,
      { action: "DISMISS_PERMANENT", firstReportId: first.id },
      new Date(due.getTime() + CSAT_DEFER_MS),
    );
    expect(await checkCsatEligibility(owner, new Date("2040-01-01"))).toMatchObject({
      reason: "DISMISSED_PERMANENT",
    });
  });
  it("returns private API projections, exposes no feedback or raw keys, and gates disabled deployments", async () => {
    const owner = await account(),
      first = await report(owner);
    await login(owner);
    const read = await GET(req());
    expect(read.headers.get("cache-control")).toContain("no-store");
    expect((await read.json()).data.firstReportId).toBe(first.id);
    const r = await POST(req(submit(first.id)));
    expect(r.status).toBe(200);
    expect(r.headers.get("vary")).toBe("Cookie");
    const data = await r.json();
    expect(data.data.status).toBe("COMPLETED");
    expect(JSON.stringify(data)).not.toMatch(/피부|feedbackComment|idempotencyKey|userId/);
    vi.stubEnv("CSAT_ENABLED", "0");
    expect((await GET(req())).status).toBe(503);
  });
  it("enforces state/rating/category consistency at the database layer", async () => {
    const owner = await account(),
      first = await report(owner);
    await expect(
      db.csatSurvey.create({
        data: { userId: owner, firstReportId: first.id, status: "COMPLETED" },
      }),
    ).rejects.toThrow();
    await expect(
      db.csatSurvey.create({
        data: { userId: owner, firstReportId: first.id, status: "COMPLETED", rating: 6 },
      }),
    ).rejects.toThrow();
    await expect(
      db.csatSurvey.create({
        data: { userId: owner, firstReportId: first.id, status: "DISMISSED_TEMPORARY" },
      }),
    ).rejects.toThrow();
  });
});
