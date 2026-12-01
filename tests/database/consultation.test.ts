import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.jar.has(name) ? { value: state.jar.get(name) } : undefined),
  }),
}));
import { getPrisma } from "@/lib/prisma";
import { assertLocalDevelopmentDatabase } from "@/lib/database-development";
import { getDatabaseUrl } from "@/lib/server-env";
import { emptyFields, type ConsultationNote } from "@/lib/consultation/types";
import {
  consultationSources,
  readConsultation,
  mutateConsultation,
} from "@/lib/consultation/service";
import { mutateRoutine } from "@/lib/routine/service";
import { GET, POST } from "@/app/api/v1/consultation/route";
import { GET as sourcesGET } from "@/app/api/v1/consultation/sources/route";
const db = getPrisma(),
  users: string[] = [];
beforeAll(() => assertLocalDevelopmentDatabase(getDatabaseUrl()));
afterEach(async () => {
  state.jar.clear();
  await db.user.deleteMany({ where: { id: { in: users } } });
  users.length = 0;
});
afterAll(() => db.$disconnect());
async function account() {
  const user = await db.user.create({ data: { nickname: "상담 노트 합성 계정" } });
  users.push(user.id);
  return user.id;
}
async function login(userId: string) {
  const token = randomBytes(32).toString("hex");
  await db.authSession.create({
    data: { userId, sessionToken: token, expiresAt: new Date(Date.now() + 600000) },
  });
  state.jar.set("app_session_token", token);
  return token;
}
const empty = (): ConsultationNote => ({ fields: emptyFields(), excerpts: [] });
function req(body?: unknown, query = "", origin = "https://miruvia.test") {
  return new Request(`https://miruvia.test/api/v1/consultation${query}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { origin, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function records(owner: string) {
  let data = await mutateRoutine(owner, 0, {
    type: "add",
    product: {
      name: "내 기존 크림",
      kind: "MOISTURIZER",
      startedOn: null,
      note: "처음 쓸 때 느낌",
    },
  });
  data = await mutateRoutine(owner, data.revision, {
    type: "note",
    date: data.today,
    text: "세안 직후 당겼음",
  });
  await db.dailySnapshot.create({
    data: {
      userId: owner,
      recordDate: new Date(`${data.today}T00:00:00Z`),
      s3Key: "private-should-never-appear",
      feedbackComment: "AI should never appear",
      feedbackSource: "AI",
    },
  });
  return consultationSources(owner);
}
describe("private consultation note boundaries", () => {
  it("starts empty, includes only reviewed sources and never returns images or AI interpretation", async () => {
    const owner = await account();
    const sources = await records(owner);
    await login(owner);
    expect((await readConsultation(owner)).note).toBeNull();
    const sourceResponse = await sourcesGET(req());
    expect(sourceResponse.headers.get("cache-control")).toContain("no-store");
    const raw = JSON.stringify(await sourceResponse.json());
    expect(raw).not.toContain("private-should-never-appear");
    expect(raw).not.toContain("AI should never appear");
    expect(raw).not.toContain("viewUrl");
    expect(sources.map((s) => s.ref.kind).sort()).toEqual(["FEELING", "PRODUCT", "SNAPSHOT"]);
    const selected = sources.find((s) => s.ref.kind === "FEELING")!;
    const note = {
      ...empty(),
      fields: { ...emptyFields(), onset: "이번 주", questions: "무엇부터 살펴볼까요?" },
      excerpts: [selected],
    };
    const response = await POST(req({ type: "save", revision: 0, note }));
    expect(response.status).toBe(200);
    const saved = await readConsultation(owner);
    expect(saved.note).toEqual(note);
    expect(saved.revision).toBe(1);
    expect(saved.note?.excerpts).toHaveLength(1);
    const current = await db.skincareRoutine.findUniqueOrThrow({ where: { userId: owner } });
    const routine = await import("@/lib/routine/service");
    const d = await routine.readRoutine(owner);
    await mutateRoutine(owner, current.revision, {
      type: "note",
      date: d.today,
      text: "나중에 바꾼 느낌",
    });
    await mutateConsultation(owner, {
      type: "save",
      revision: 1,
      note: { ...note, fields: { ...note.fields, changes: "수면 시간이 바뀜" } },
    });
    expect((await readConsultation(owner)).note?.excerpts[0].text).toBe("세안 직후 당겼음");
    await mutateConsultation(owner, { type: "clear", revision: 2 });
    expect((await readConsultation(owner)).note).toBeNull();
    expect((await consultationSources(owner)).length).toBe(3);
  });
  it("isolates owners and rejects forged or changed source text, expired sessions and CSRF", async () => {
    const owner = await account(),
      other = await account();
    const foreign = await records(other);
    const mine = await records(owner);
    await login(owner);
    expect(
      (await POST(req({ type: "save", revision: 0, note: { ...empty(), excerpts: [foreign[0]] } })))
        .status,
    ).toBe(404);
    expect(
      (
        await POST(
          req({
            type: "save",
            revision: 0,
            note: { ...empty(), excerpts: [{ ...mine[0], text: "추측으로 바꾼 문구" }] },
          }),
        )
      ).status,
    ).toBe(409);
    expect(
      (await POST(req({ type: "save", revision: 0, note: empty(), userId: other }))).status,
    ).toBe(400);
    expect((await GET(req(undefined, `?userId=${other}`))).status).toBe(400);
    expect((await sourcesGET(req(undefined, `?userId=${other}`))).status).toBe(400);
    expect(
      (await POST(req({ type: "save", revision: 0, note: empty() }, "", "https://foreign.test")))
        .status,
    ).toBe(403);
    expect((await readConsultation(owner)).note).toBeNull();
    await mutateConsultation(other, {
      type: "save",
      revision: 0,
      note: { ...empty(), fields: { ...emptyFields(), questions: "다른 계정만의 질문" } },
    });
    const ownRead = await GET(req());
    expect((await ownRead.json()).data.note).toBeNull();
    const ownSources = JSON.stringify(await (await sourcesGET(req())).json());
    expect(ownSources).toContain(mine[0].ref.id);
    expect(ownSources).not.toContain(foreign[0].ref.id);
    const token = state.jar.get("app_session_token")!;
    await db.authSession.delete({ where: { sessionToken: token } });
    expect((await POST(req({ type: "save", revision: 0, note: empty() }))).status).toBe(401);
    expect((await sourcesGET(req())).status).toBe(401);
    await login(owner);
    const expired = state.jar.get("app_session_token")!;
    await db.authSession.update({
      where: { sessionToken: expired },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await GET(req())).status).toBe(401);
    state.jar.clear();
    expect((await GET(req())).status).toBe(401);
  });
  it("rejects stale writes, bounds input and cascades only the deleted owner", async () => {
    const owner = await account(),
      other = await account();
    await login(owner);
    const note = {
      ...empty(),
      fields: {
        ...emptyFields(),
        circumstances: "<script>alert('synthetic')</script>\n관찰한 내용",
      },
    };
    const results = await Promise.allSettled([
      mutateConsultation(owner, { type: "save", revision: 0, note }),
      mutateConsultation(owner, {
        type: "save",
        revision: 0,
        note: { ...note, fields: { ...note.fields, questions: "두 번째 초안" } },
      }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect((await readConsultation(owner)).revision).toBe(1);
    expect((await POST(req({ type: "clear", revision: 0 }))).status).toBe(409);
    expect(
      (
        await POST(
          req({
            type: "save",
            revision: 1,
            note: { ...empty(), fields: { ...emptyFields(), changes: "가".repeat(1201) } },
          }),
        )
      ).status,
    ).toBe(400);
    expect((await POST(req({ padding: "x".repeat(70000) }))).status).toBe(400);
    await mutateConsultation(other, {
      type: "save",
      revision: 0,
      note: { ...empty(), fields: { ...emptyFields(), questions: "다른 계정 질문" } },
    });
    await db.user.delete({ where: { id: owner } });
    expect(await db.consultationNote.count({ where: { userId: owner } })).toBe(0);
    expect((await readConsultation(other)).note?.fields.questions).toBe("다른 계정 질문");
  });
});
