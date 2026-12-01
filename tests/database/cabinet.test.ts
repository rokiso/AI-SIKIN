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
import { type CabinetInfo } from "@/lib/routine/cabinet";
import { mutateRoutine, readRoutine } from "@/lib/routine/service";
import { emptyPlan, routineResponseSchema } from "@/lib/routine/types";
import { GET, POST } from "@/app/api/v1/routine/route";

const db = getPrisma(),
  users: string[] = [];
const product = {
  name: "보유 크림",
  kind: "MOISTURIZER" as const,
  startedOn: "2026-01-01",
  note: "기존 제품 메모",
};
const storage: CabinetInfo = {
  openedOn: "2026-02-01",
  expiresOn: "2027-06-30",
  periodAfterOpening: { amount: 12, unit: "MONTHS" },
  storageNote: "서늘한 실내 보관 · 원래 표시 확인",
  status: "IN_USE",
};
beforeAll(() => assertLocalDevelopmentDatabase(getDatabaseUrl()));
afterEach(async () => {
  state.jar.clear();
  await db.user.deleteMany({ where: { id: { in: users } } });
  users.length = 0;
});
afterAll(() => db.$disconnect());
async function account() {
  const row = await db.user.create({ data: { nickname: "보관함 검증" } });
  users.push(row.id);
  return row.id;
}
async function login(userId: string) {
  const token = randomBytes(32).toString("hex");
  await db.authSession.create({
    data: { userId, sessionToken: token, expiresAt: new Date(Date.now() + 600000) },
  });
  state.jar.set("app_session_token", token);
  return token;
}
function request(body?: unknown, origin = "https://miruvia.test") {
  return new Request("https://miruvia.test/api/v1/routine", {
    method: body === undefined ? "GET" : "POST",
    headers: { origin, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe("private cabinet metadata and routine consistency", () => {
  it("updates the same product, preserves storage during ordinary edits and does not derive dates", async () => {
    const owner = await account();
    let data = await mutateRoutine(owner, 0, { type: "add", product });
    const id = data.plan.products[0].id;
    expect(data.plan.products[0].storage).toBeUndefined();
    data = await mutateRoutine(owner, data.revision, { type: "cabinet", id, storage });
    data = await mutateRoutine(owner, data.revision, {
      type: "edit",
      id,
      product: { ...product, name: "이름만 수정" },
    });
    expect(data.plan.products).toHaveLength(1);
    expect(data.plan.products[0].id).toBe(id);
    expect(data.plan.products[0].storage).toEqual(storage);
    data = await mutateRoutine(owner, data.revision, {
      type: "cabinet",
      id,
      storage: { ...storage, expiresOn: null, periodAfterOpening: null },
    });
    expect(data.plan.products[0].storage?.expiresOn).toBeNull();
    expect(data.plan.products[0].storage?.periodAfterOpening).toBeNull();
    expect(data.plan.products[0].startedOn).toBe("2026-01-01");
    expect((await readRoutine(owner)).plan.products[0]).toEqual(data.plan.products[0]);
  });
  it("atomically removes finished or stopped products from both periods and today's checks without erasing notes", async () => {
    const owner = await account();
    let data = await mutateRoutine(owner, 0, { type: "add", product });
    const id = data.plan.products[0].id;
    data = await mutateRoutine(owner, data.revision, {
      type: "note",
      date: data.today,
      text: "개인 느낌 기록 보존",
    });
    for (const status of ["FINISHED", "STOPPED"] as const) {
      data = await mutateRoutine(owner, data.revision, { type: "cabinet", id, storage });
      for (const period of ["am", "pm"] as const) {
        data = await mutateRoutine(owner, data.revision, { type: "place", id, period });
        data = await mutateRoutine(owner, data.revision, {
          type: "check",
          id,
          period,
          date: data.today,
          checked: true,
        });
      }
      data = await mutateRoutine(owner, data.revision, {
        type: "cabinet",
        id,
        storage: { ...storage, status },
      });
      expect(data.plan.am).toEqual([]);
      expect(data.plan.pm).toEqual([]);
      expect(data.day.amUsed).toEqual([]);
      expect(data.day.pmUsed).toEqual([]);
      expect(data.day.note).toBe("개인 느낌 기록 보존");
      expect(data.plan.products).toHaveLength(1);
      expect(data.plan.products[0].storage?.status).toBe(status);
      await expect(
        mutateRoutine(owner, data.revision, { type: "place", id, period: "am" }),
      ).rejects.toMatchObject({ code: "INACTIVE_PRODUCT" });
    }
    data = await mutateRoutine(owner, data.revision, { type: "cabinet", id, storage });
    expect(data.plan.am).toEqual([]);
    expect(data.plan.pm).toEqual([]);
  });
  it("reauthorizes every metadata save and rejects another owner's product, identity selectors and revoked sessions", async () => {
    const owner = await account(),
      other = await account();
    const data = await mutateRoutine(owner, 0, { type: "add", product });
    const id = data.plan.products[0].id;
    const mutation = { revision: 0, command: { type: "cabinet", id, storage } };
    expect((await POST(request(mutation))).status).toBe(401);
    await login(other);
    expect((await POST(request(mutation))).status).toBe(404);
    expect((await POST(request({ ...mutation, userId: owner }))).status).toBe(400);
    expect(
      routineResponseSchema.parse(await (await GET(request())).json()).data.plan.products,
    ).toEqual([]);
    const token = await login(owner);
    expect(
      (await POST(request({ ...mutation, revision: data.revision }, "https://attacker.invalid")))
        .status,
    ).toBe(403);
    await db.authSession.delete({ where: { sessionToken: token } });
    expect((await POST(request({ ...mutation, revision: data.revision }))).status).toBe(401);
    expect((await readRoutine(owner)).plan.products[0].storage).toBeUndefined();
  });
  it("validates opening dates and imported status, and accepts all 20 bounded Korean product/storage notes", async () => {
    const owner = await account();
    await login(owner);
    const plan = emptyPlan();
    for (let i = 0; i < 20; i++)
      plan.products.push({
        id: randomUUID(),
        name: "가".repeat(80),
        kind: "MOISTURIZER",
        startedOn: null,
        note: "나".repeat(200),
        storage: { ...storage, storageNote: "다".repeat(300) },
      });
    const body = { revision: 0, command: { type: "import", plan } };
    expect(Buffer.byteLength(JSON.stringify(body))).toBeGreaterThan(32768);
    const response = await POST(request(body));
    expect(response.status).toBe(200);
    let data = routineResponseSchema.parse(await response.json()).data;
    expect(data.plan.products).toHaveLength(20);
    expect(data.plan.products[0].storage?.storageNote).toHaveLength(300);
    const id = data.plan.products[0].id;
    for (const invalid of [
      { ...storage, openedOn: "2999-01-01" },
      { ...storage, openedOn: "2026-02-30" },
      { ...storage, periodAfterOpening: { amount: 0, unit: "MONTHS" } },
      { ...storage, userId: owner },
    ])
      expect(
        (
          await POST(
            request({
              revision: data.revision,
              command: { type: "cabinet", id, storage: invalid },
            }),
          )
        ).status,
      ).toBe(400);
    expect(
      (
        await POST(
          request({
            revision: data.revision,
            command: {
              type: "cabinet",
              id,
              storage: { ...storage, storageNote: "x".repeat(70000) },
            },
          }),
        )
      ).status,
    ).toBe(400);
    data = await readRoutine(owner);
    expect(data.plan.products[0].storage?.storageNote).toHaveLength(300);
    const other = await account();
    await login(other);
    const inactive = {
      ...emptyPlan(),
      products: [
        { ...product, id: randomUUID(), storage: { ...storage, status: "FINISHED" as const } },
      ],
    };
    inactive.am = [inactive.products[0].id];
    expect(
      (await POST(request({ revision: 0, command: { type: "import", plan: inactive } }))).status,
    ).toBe(400);
    inactive.am = [];
    inactive.products[0].storage.openedOn = "2999-01-01";
    expect(
      (await POST(request({ revision: 0, command: { type: "import", plan: inactive } }))).status,
    ).toBe(400);
  });
  it("detects concurrent state edits without partial removal and cascades cabinet data only for its owner", async () => {
    const owner = await account(),
      other = await account();
    let data = await mutateRoutine(owner, 0, { type: "add", product });
    const id = data.plan.products[0].id;
    data = await mutateRoutine(owner, data.revision, { type: "place", id, period: "am" });
    const results = await Promise.allSettled([
      mutateRoutine(owner, data.revision, {
        type: "cabinet",
        id,
        storage: { ...storage, status: "FINISHED" },
      }),
      mutateRoutine(owner, data.revision, {
        type: "edit",
        id,
        product: { ...product, name: "다른 탭 수정" },
      }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "ROUTINE_CONFLICT" },
    });
    data = await readRoutine(owner);
    expect(data.plan.products).toHaveLength(1);
    expect(data.plan.am).toEqual(data.plan.products[0].storage?.status === "FINISHED" ? [] : [id]);
    await mutateRoutine(other, 0, { type: "note", date: getKstDate(), text: "다른 계정 보존" });
    await db.user.delete({ where: { id: owner } });
    expect(await db.skincareRoutine.count({ where: { userId: owner } })).toBe(0);
    expect((await readRoutine(other)).day.note).toBe("다른 계정 보존");
  });
});
