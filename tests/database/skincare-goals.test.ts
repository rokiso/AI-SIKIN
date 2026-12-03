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
import { getKstDate } from "@/lib/dashboard/date";
import { readGoals, saveGoals, goalActivity } from "@/lib/goals/service";
import { GET, POST } from "@/app/api/v1/goals/route";
import { GET as activityGET } from "@/app/api/v1/goals/activity/route";
import type { SkinGoal } from "@/lib/goals/types";
const db = getPrisma(),
  users: string[] = [];
beforeAll(() => assertLocalDevelopmentDatabase(getDatabaseUrl()));
afterEach(async () => {
  jar.clear();
  await db.user.deleteMany({ where: { id: { in: users } } });
  users.length = 0;
});
afterAll(() => db.$disconnect());
async function account() {
  const u = await db.user.create({ data: { nickname: "목표 합성 계정" } });
  users.push(u.id);
  return u.id;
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
  jar.set("app_session_token", token);
}
const goal = (): SkinGoal => ({
  id: randomUUID(),
  title: "세안 후 당김 살펴보기",
  reviewOn: "2020-01-01",
  note: "기존 습관부터",
  status: "ACTIVE",
});
function req(body?: unknown, suffix = "", origin = "https://miruvia.test") {
  return new Request(`https://miruvia.test/api/v1/goals${suffix}`, {
    method: body ? "POST" : "GET",
    headers: { origin, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
describe("private skin goals", () => {
  it("reads a genuine empty state without creating goal, routine or photo rows", async () => {
    const owner = await account();
    await login(owner);
    const r = await GET(req());
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect((await r.json()).data).toEqual({ accountId: owner, revision: 0, goals: [] });
    expect(await db.skincareGoals.count({ where: { userId: owner } })).toBe(0);
    const context = await goalActivity(owner);
    expect(context).toMatchObject({
      morningChecked: false,
      eveningChecked: false,
      snapshotRecorded: false,
    });
    expect(await db.skincareRoutine.count({ where: { userId: owner } })).toBe(0);
  });
  it("saves only the current owner's goals, preserves manual states and permits returning from a pause", async () => {
    const owner = await account(),
      other = await account();
    const item = goal();
    await login(owner);
    const write = await POST(
      req({ type: "save", expectedAccountId: owner, revision: 0, goals: [item] }),
    );
    expect(write.status).toBe(200);
    expect((await readGoals(owner)).goals).toEqual([item]);
    expect((await readGoals(other)).goals).toEqual([]);
    await saveGoals(owner, {
      type: "save",
      expectedAccountId: owner,
      revision: 1,
      goals: [{ ...item, status: "PAUSED" }],
    });
    await saveGoals(owner, {
      type: "save",
      expectedAccountId: owner,
      revision: 2,
      goals: [{ ...item, status: "FINISHED" }],
    });
    await saveGoals(owner, { type: "save", expectedAccountId: owner, revision: 3, goals: [item] });
    expect((await readGoals(owner)).goals[0].status).toBe("ACTIVE");
    await login(other);
    expect((await (await GET(req())).json()).data.goals).toEqual([]);
    expect(
      (await POST(req({ type: "save", expectedAccountId: owner, revision: 0, goals: [] }))).status,
    ).toBe(409);
    expect((await readGoals(owner)).goals).toEqual([item]);
  });
  it("serializes concurrent writes and rejects retrying an already committed revision", async () => {
    const owner = await account();
    const a = { type: "save" as const, expectedAccountId: owner, revision: 0, goals: [goal()] };
    const outcomes = await Promise.allSettled([
      saveGoals(owner, a),
      saveGoals(owner, { ...a, goals: [goal()] }),
    ]);
    expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await readGoals(owner)).revision).toBe(1);
    expect((await readGoals(owner)).goals).toHaveLength(1);
    await expect(saveGoals(owner, a)).rejects.toMatchObject({ status: 409 });
  });
  it("enforces limits and imports only into an empty account without touching source records", async () => {
    const owner = await account();
    await login(owner);
    const originals = [goal(), goal(), goal()];
    expect(
      (
        await POST(
          req({
            type: "save",
            expectedAccountId: owner,
            revision: 0,
            goals: [...originals, goal()],
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await POST(
          req({
            type: "save",
            expectedAccountId: owner,
            revision: 0,
            goals: [originals[0], originals[0]],
          }),
        )
      ).status,
    ).toBe(400);
    const imported = await saveGoals(owner, {
      type: "import",
      expectedAccountId: owner,
      revision: 0,
      goals: originals,
    });
    expect(imported.goals.map((g) => g.title)).toEqual(originals.map((g) => g.title));
    expect(imported.goals[0].id).not.toBe(originals[0].id);
    await expect(
      saveGoals(owner, { type: "import", expectedAccountId: owner, revision: 1, goals: [goal()] }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      db.skincareGoals.update({
        where: { userId: owner },
        data: { goals: [...originals, goal()] },
      }),
    ).rejects.toThrow();
    expect(await db.skincareRoutine.count({ where: { userId: owner } })).toBe(0);
  });
  it("reuses actual checks/photos without changing goals or judging missing records", async () => {
    const owner = await account(),
      other = await account(),
      item = goal(),
      productId = randomUUID();
    await saveGoals(owner, { type: "save", expectedAccountId: owner, revision: 0, goals: [item] });
    const before = await readGoals(owner);
    expect(await goalActivity(owner)).toMatchObject({
      morningChecked: false,
      eveningChecked: false,
      snapshotRecorded: false,
    });
    const date = new Date(`${getKstDate()}T00:00:00Z`);
    await db.skincareRoutine.create({
      data: {
        userId: owner,
        plan: {
          products: [
            { id: productId, name: "기존 제품", kind: "MOISTURIZER", startedOn: null, note: "" },
          ],
          am: [productId],
          pm: [],
        },
      },
    });
    await db.skincareRoutineDay.create({
      data: { userId: owner, recordDate: date, amUsed: [productId], pmUsed: [], note: "느낌" },
    });
    await db.dailySnapshot.create({
      data: {
        userId: owner,
        recordDate: date,
        s3Key: "private-photo-not-returned",
        feedbackComment: "NO_AI_SCORES",
        feedbackSource: "AI",
      },
    });
    expect(await goalActivity(owner)).toMatchObject({
      morningChecked: true,
      eveningChecked: false,
      snapshotRecorded: true,
    });
    expect(await readGoals(owner)).toEqual(before);
    await login(other);
    const response = await activityGET(req());
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).not.toMatch(/private-photo|NO_AI_SCORES|기존 제품|느낌/);
    await saveGoals(owner, { type: "save", expectedAccountId: owner, revision: 1, goals: [] });
    expect(await db.dailySnapshot.count({ where: { userId: owner } })).toBe(1);
    expect(await db.skincareRoutineDay.count({ where: { userId: owner } })).toBe(1);
  });
  it("blocks anonymous, forged selectors, cross-origin writes, expired/revoked sessions, and cascades deletion", async () => {
    const owner = await account(),
      other = await account();
    expect((await GET(req())).status).toBe(401);
    expect((await activityGET(req())).status).toBe(401);
    await login(owner);
    expect((await GET(req(undefined, `?userId=${other}`))).status).toBe(400);
    expect((await activityGET(req(undefined, "?id=other"))).status).toBe(400);
    const mutation = {
      type: "save" as const,
      expectedAccountId: owner,
      revision: 0,
      goals: [goal()],
    };
    expect((await POST(req(mutation, "", "https://other.invalid"))).status).toBe(403);
    expect((await POST(req({ ...mutation, userId: other }))).status).toBe(400);
    await saveGoals(owner, mutation);
    await db.authSession.deleteMany({ where: { userId: owner } });
    expect((await GET(req())).status).toBe(401);
    await login(owner, true);
    expect((await GET(req())).status).toBe(401);
    await saveGoals(other, { ...mutation, expectedAccountId: other });
    await db.user.delete({ where: { id: owner } });
    expect(await db.skincareGoals.count({ where: { userId: owner } })).toBe(0);
    expect((await readGoals(other)).goals).toHaveLength(1);
  });
});
