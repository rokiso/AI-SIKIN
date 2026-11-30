import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.jar.has(name) ? { value: state.jar.get(name) } : undefined),
  }),
}));
import { getPrisma } from "@/lib/prisma";
import { assertLocalDevelopmentDatabase } from "@/lib/database-development";
import { getDatabaseUrl } from "@/lib/server-env";
import { getKstDate } from "@/lib/dashboard/date";
import { createGuestSession } from "@/lib/session/guest-proof";
import { mutateRoutine, readRoutine } from "@/lib/routine/service";
import {
  emptyPlan,
  routineResponseSchema,
  type RoutineCommand,
  type RoutinePlan,
} from "@/lib/routine/types";
import { GET, POST } from "@/app/api/v1/routine/route";

const db = getPrisma(),
  users = new Set<string>();
const product = {
  name: "이미 가진 보습제",
  kind: "MOISTURIZER" as const,
  startedOn: "2026-01-01",
  note: "새 구매 없이 사용량 살펴보기",
};
beforeAll(() => assertLocalDevelopmentDatabase(getDatabaseUrl()));
afterEach(async () => {
  state.jar.clear();
  await db.user.deleteMany({ where: { id: { in: [...users] } } });
  users.clear();
  vi.restoreAllMocks();
});
afterAll(() => db.$disconnect());
async function account() {
  const row = await db.user.create({ data: { nickname: "루틴 검증" } });
  users.add(row.id);
  return row.id;
}
async function login(userId: string, expired = false) {
  const sessionToken = randomBytes(32).toString("hex");
  await db.authSession.create({
    data: { userId, sessionToken, expiresAt: new Date(Date.now() + (expired ? -60000 : 600000)) },
  });
  state.jar.set("app_session_token", sessionToken);
  return sessionToken;
}
const request = (body?: unknown, query = "", origin = "https://miruvia.test") =>
  new Request(`https://miruvia.test/api/v1/routine${query}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { origin, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
async function read() {
  return routineResponseSchema.parse(await (await GET(request())).json()).data;
}
async function act(revision: number, command: RoutineCommand) {
  const response = await POST(request({ revision, command }));
  expect(response.status).toBe(200);
  return routineResponseSchema.parse(await response.json()).data;
}

describe("private skincare routine", () => {
  it("rejects anonymous, signed guests, expired and revoked members before saving", async () => {
    const owner = await account();
    for (const mode of ["anonymous", "guest", "expired", "revoked"]) {
      state.jar.clear();
      if (mode === "guest") {
        const guest = createGuestSession();
        state.jar.set("x-guest-session-id", guest.guestDeviceId);
        state.jar.set("sikin_guest_proof", guest.proof);
      }
      if (mode === "expired") await login(owner, true);
      if (mode === "revoked") {
        const token = await login(owner);
        await db.authSession.delete({ where: { sessionToken: token } });
      }
      expect((await GET(request())).status).toBe(401);
      expect((await POST(request({ revision: 0, command: { type: "add", product } }))).status).toBe(
        401,
      );
    }
    expect(await db.skincareRoutine.count({ where: { userId: owner } })).toBe(0);
  });
  it("scopes every read and product mutation to the live owner, rejecting selectors and stolen IDs", async () => {
    const owner = await account(),
      stranger = await account();
    await login(owner);
    const mine = await act(0, { type: "add", product });
    await login(stranger);
    expect((await read()).plan.products).toEqual([]);
    expect((await GET(request(undefined, `?userId=${owner}`))).status).toBe(400);
    expect(
      (await POST(request({ userId: owner, revision: 0, command: { type: "add", product } })))
        .status,
    ).toBe(400);
    for (const command of [
      { type: "edit", id: mine.plan.products[0].id, product },
      { type: "delete", id: mine.plan.products[0].id },
      { type: "place", id: mine.plan.products[0].id, period: "am" },
    ] as const) {
      expect((await POST(request({ revision: 0, command }))).status).toBe(404);
    }
    const forged = request({
      revision: 0,
      command: { type: "add", product: { ...product, name: "내 제품" } },
    });
    forged.headers.set("x-user-id", owner);
    expect((await POST(forged)).status).toBe(200);
    expect((await readRoutine(owner)).plan.products[0].name).toBe(product.name);
    expect((await readRoutine(stranger)).plan.products[0].name).toBe("내 제품");
    const res = await GET(request());
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("vary")).toBe("Cookie");
    expect(await res.text()).not.toContain(owner);
  });
  it("persists AM/PM placement, order, separate checks, edits and non-causal notes", async () => {
    const user = await account();
    await login(user);
    let data = await act(0, { type: "add", product });
    const first = data.plan.products[0].id;
    data = await act(data.revision, {
      type: "add",
      product: { ...product, name: "기존 토너", kind: "TONER", startedOn: null },
    });
    const second = data.plan.products[1].id;
    for (const [id, period] of [
      [first, "am"],
      [second, "am"],
      [first, "pm"],
    ] as const)
      data = await act(data.revision, { type: "place", id, period });
    data = await act(data.revision, { type: "place", id: first, period: "am" });
    expect(data.plan.am).toHaveLength(2);
    data = await act(data.revision, { type: "move", id: second, period: "am", direction: "up" });
    expect(data.plan.am).toEqual([second, first]);
    data = await act(data.revision, {
      type: "check",
      id: first,
      period: "am",
      date: data.today,
      checked: true,
    });
    expect(data.day.amUsed).toEqual([first]);
    expect(data.day.pmUsed).toEqual([]);
    data = await act(data.revision, {
      type: "note",
      text: "세안 후 당김. 제품 때문인지는 모르겠고 난방도 켰음.",
      date: data.today,
    });
    data = await act(data.revision, {
      type: "edit",
      id: first,
      product: { ...product, name: "제품명 수정", note: "사용량 조절 중" },
    });
    expect((await read()).plan.products[0]).toMatchObject({
      id: first,
      name: "제품명 수정",
      note: "사용량 조절 중",
    });
    data = await act(data.revision, { type: "unplace", id: first, period: "am" });
    expect(data.day.amUsed).toEqual([]);
    expect(data.plan.products).toHaveLength(2);
    data = await act(data.revision, { type: "delete", id: first });
    expect(data.plan.pm).toEqual([]);
    expect(data.day.note).toContain("난방");
    expect(data.recentNotes[0].note).toBe(data.day.note);
    data = await act(data.revision, { type: "note", text: "", date: data.today });
    expect(data.recentNotes).toEqual([]);
  });
  it("rejects stale/replayed and simultaneous commands without lost updates or duplicate products", async () => {
    const user = await account();
    const results = await Promise.allSettled([
      mutateRoutine(user, 0, { type: "add", product }),
      mutateRoutine(user, 0, { type: "add", product: { ...product, name: "다른 탭" } }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
    await expect(mutateRoutine(user, 0, { type: "add", product })).rejects.toMatchObject({
      status: 409,
    });
    expect((await readRoutine(user)).plan.products).toHaveLength(1);
  });
  it("uses the existing Korean record date, resets daily checks and refuses a stale day", async () => {
    const user = await account(),
      before = new Date("2026-11-30T14:59:00Z"),
      after = new Date("2026-11-30T15:01:00Z");
    let data = await mutateRoutine(user, 0, { type: "add", product }, before);
    const id = data.plan.products[0].id;
    data = await mutateRoutine(user, data.revision, { type: "place", id, period: "am" }, before);
    data = await mutateRoutine(
      user,
      data.revision,
      { type: "check", id, period: "am", checked: true, date: "2026-11-30" },
      before,
    );
    data = await mutateRoutine(
      user,
      data.revision,
      { type: "note", text: "전날의 느낌", date: "2026-11-30" },
      before,
    );
    const next = await readRoutine(user, after);
    expect(next.today).toBe("2026-12-01");
    expect(next.day).toEqual({ amUsed: [], pmUsed: [], note: "" });
    expect(next.recentNotes).toEqual([{ date: "2026-11-30", note: "전날의 느낌" }]);
    await expect(
      mutateRoutine(
        user,
        data.revision,
        { type: "check", id, period: "am", checked: true, date: "2026-11-30" },
        after,
      ),
    ).rejects.toMatchObject({ status: 409, code: "DAY_CHANGED" });
    expect((await readRoutine(user, after)).revision).toBe(data.revision);
  });
  it("imports only an explicitly supplied plan into an empty account and replaces trial IDs", async () => {
    const user = await account(),
      id = randomUUID();
    const plan: RoutinePlan = { products: [{ ...product, id }], am: [id], pm: [] };
    const data = await mutateRoutine(user, 0, { type: "import", plan });
    expect(data.plan.products[0].id).not.toBe(id);
    expect(data.plan.am).toEqual([data.plan.products[0].id]);
    expect(data.day.note).toBe("");
    await expect(
      mutateRoutine(user, data.revision, { type: "import", plan }),
    ).rejects.toMatchObject({ status: 409, code: "ROUTINE_NOT_EMPTY" });
    expect((await readRoutine(user)).plan.products).toHaveLength(1);
  });
  it("validates payload size, CSRF, unknown fields, real dates and owned placement", async () => {
    const user = await account();
    await login(user);
    expect(
      (
        await POST(
          request(
            { revision: 0, command: { type: "add", product } },
            "",
            "https://attacker.invalid",
          ),
        )
      ).status,
    ).toBe(403);
    for (const command of [
      { type: "add", product: { ...product, name: " " } },
      { type: "add", product: { ...product, startedOn: "2026-02-30" } },
      { type: "add", product: { ...product, startedOn: "2999-12-31" } },
      { type: "add", product: { ...product, ownerId: user } },
      { type: "import", plan: { products: [], am: [randomUUID()], pm: [] } },
    ])
      expect((await POST(request({ revision: 0, command }))).status).toBe(400);
    expect(
      (
        await POST(
          request({
            revision: 0,
            command: { type: "note", text: "x".repeat(40000), date: getKstDate() },
          }),
        )
      ).status,
    ).toBe(400);
    let data = await act(0, { type: "add", product });
    expect(
      (
        await POST(
          request({
            revision: data.revision,
            command: {
              type: "check",
              id: data.plan.products[0].id,
              period: "am",
              date: data.today,
              checked: true,
            },
          }),
        )
      ).status,
    ).toBe(404);
    data = await read();
    expect(data.revision).toBe(1);
  });
  it("accepts bounded full Korean trial plans, enforces the product limit and retains older notes", async () => {
    const user = await account();
    await login(user);
    const plan = emptyPlan();
    for (let i = 0; i < 20; i++)
      plan.products.push({
        ...product,
        id: randomUUID(),
        name: "가".repeat(80),
        note: "나".repeat(200),
      });
    const data = await act(0, { type: "import", plan });
    expect(data.plan.products).toHaveLength(20);
    expect(
      (await POST(request({ revision: data.revision, command: { type: "add", product } }))).status,
    ).toBe(400);
    for (let day = 1; day <= 9; day++)
      await db.skincareRoutineDay.create({
        data: {
          userId: user,
          recordDate: new Date(`2026-01-${String(day).padStart(2, "0")}T00:00:00Z`),
          amUsed: [],
          pmUsed: [],
          note: `느낌 ${day}`,
        },
      });
    expect((await readRoutine(user)).recentNotes).toHaveLength(7);
    expect(await db.skincareRoutineDay.count({ where: { userId: user } })).toBe(9);
  });
  it("reuses only the owner's existing snapshot marker and cascades private rows on deletion", async () => {
    const owner = await account(),
      other = await account();
    await mutateRoutine(owner, 0, { type: "note", text: "개인 느낌", date: getKstDate() });
    await mutateRoutine(other, 0, { type: "note", text: "다른 계정 느낌", date: getKstDate() });
    await db.dailySnapshot.create({
      data: {
        userId: other,
        recordDate: new Date(`${getKstDate()}T00:00:00Z`),
        s3Key: `routine-fixture/${randomUUID()}.jpg`,
        feedbackComment: "기존 기록",
        feedbackSource: "GENERAL_GUIDANCE",
      },
    });
    expect((await readRoutine(owner)).snapshotRecorded).toBe(false);
    expect((await readRoutine(other)).snapshotRecorded).toBe(true);
    await db.user.delete({ where: { id: owner } });
    expect(await db.skincareRoutineDay.count({ where: { userId: owner } })).toBe(0);
    expect(await db.skincareRoutine.count({ where: { userId: owner } })).toBe(0);
    expect((await readRoutine(other)).day.note).toBe("다른 계정 느낌");
  });
  it("fails visibly on unreadable stored data instead of claiming an empty successful routine", async () => {
    const user = await account();
    await login(user);
    await db.skincareRoutine.create({ data: { userId: user, plan: { invalid: true } } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect((await response.json()).success).toBe(false);
    expect(log).toHaveBeenCalledWith("[routine] Private routine request failed");
  });
});
