import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ jar: new Map<string, string>(), sign: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.jar.has(name) ? { value: state.jar.get(name) } : undefined),
  }),
}));
vi.mock("@/lib/storage/s3-vault", () => ({ signImageView: state.sign }));
import { getPrisma } from "@/lib/prisma";
import { getDatabaseUrl } from "@/lib/server-env";
import { assertLocalDevelopmentDatabase } from "@/lib/database-development";
import { getKstDate } from "@/lib/dashboard/date";
import { shiftReviewDate } from "@/lib/review/types";
import { readSkinReview } from "@/lib/review/service";
import { GET } from "@/app/api/v1/skin-review/route";
import {
  consultationSources,
  mutateConsultation,
  readConsultation,
} from "@/lib/consultation/service";
import { emptyFields } from "@/lib/consultation/types";

const db = getPrisma(),
  users: string[] = [];
const today = () => getKstDate();
beforeAll(() => assertLocalDevelopmentDatabase(getDatabaseUrl()));
beforeEach(() => {
  state.jar.clear();
  state.sign.mockReset();
  state.sign.mockImplementation(
    async (key: string) => `https://private-images.invalid/${key}?synthetic-signature=1`,
  );
});
afterEach(async () => {
  vi.restoreAllMocks();
  state.jar.clear();
  await db.user.deleteMany({ where: { id: { in: users } } });
  users.length = 0;
});
afterAll(() => db.$disconnect());
async function account() {
  const row = await db.user.create({ data: { nickname: "돌아보기 합성 계정" } });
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
const req = (from: string, to: string, suffix = "") =>
  new Request(`https://miruvia.test/api/v1/skin-review?from=${from}&to=${to}${suffix}`);
async function photo(userId: string, date: string, key: string) {
  return db.dailySnapshot.create({
    data: {
      userId,
      recordDate: new Date(`${date}T00:00:00Z`),
      s3Key: key,
      feedbackComment: "AI_PRIVATE_SCORE_NOT_FOR_REVIEW",
      feedbackSource: "AI",
      hydrationLevel: "HIGH",
      soothingLevel: "LOW",
      sebumLevel: "HIGH",
    },
  });
}
async function plan(userId: string, startedOn: string) {
  const id = randomUUID();
  await db.skincareRoutine.create({
    data: {
      userId,
      revision: 3,
      plan: {
        products: [
          { id, name: "현재 등록된 제품", kind: "MOISTURIZER", startedOn, note: "등록 정보" },
          {
            id: randomUUID(),
            name: "시작일 미등록 제품",
            kind: "TONER",
            startedOn: null,
            note: "",
          },
        ],
        am: [id],
        pm: [id],
      },
    },
  });
  return id;
}

describe("private skin review and consultation selection", () => {
  it("returns explicit absent records and private headers without writes", async () => {
    const owner = await account();
    await login(owner);
    const response = await GET(req(shiftReviewDate(today(), -1), today()));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.json();
    expect(body.data.days).toHaveLength(2);
    for (const day of body.data.days)
      expect(day).toMatchObject({ photo: null, feeling: null, starts: [] });
    expect(await db.skincareRoutine.count({ where: { userId: owner } })).toBe(0);
    expect(await db.consultationNote.count({ where: { userId: owner } })).toBe(0);
    expect(state.sign).not.toHaveBeenCalled();
  });
  it("queries only the owner, signs only their photos, and never projects today's placement or AI findings", async () => {
    const owner = await account(),
      other = await account(),
      date = shiftReviewDate(today(), -45);
    const productId = await plan(owner, date);
    const ownPhoto = await photo(owner, date, "owner-photo");
    await photo(other, date, "foreign-private-photo");
    await plan(other, date);
    await db.skincareRoutineDay.create({
      data: {
        userId: owner,
        recordDate: new Date(`${date}T00:00:00Z`),
        amUsed: [productId],
        pmUsed: [],
        note: "날짜별 실제 메모",
      },
    });
    await db.skincareRoutineDay.create({
      data: {
        userId: other,
        recordDate: new Date(`${date}T00:00:00Z`),
        amUsed: [],
        pmUsed: [],
        note: "다른 계정 비공개 메모",
      },
    });
    await login(owner);
    const response = await GET(req(date, shiftReviewDate(date, 1)));
    const body = await response.json();
    expect(body.data.days[0]).toMatchObject({
      date,
      photo: { excerpt: { ref: { id: ownPhoto.id } } },
      feeling: { text: "날짜별 실제 메모" },
      starts: [{ ref: { id: productId } }],
    });
    expect(body.data.days[1]).toMatchObject({ photo: null, feeling: null, starts: [] });
    expect(body.data.undatedProductCount).toBe(1);
    expect(body.data.days[0].photo.thumbnailUrl).toBe(`/api/v1/privacy/photos/${ownPhoto.id}/image`);
    expect(state.sign).not.toHaveBeenCalled();
    expect(JSON.stringify(body)).not.toMatch(
      /foreign-private|다른 계정 비공개|AI_PRIVATE|amUsed|pmUsed|"am"|"pm"|현재 배치|"s3Key"|conditions/,
    );
    expect(
      (await db.skincareRoutine.findUniqueOrThrow({ where: { userId: owner } })).revision,
    ).toBe(3);
  });
  it("rejects anonymous, forged selectors, revoked sessions and invalid date ranges before signing", async () => {
    const owner = await account();
    expect((await GET(req(today(), today()))).status).toBe(401);
    await login(owner);
    for (const suffix of ["&userId=other", "&from=2026-01-01", "&photoId=other"])
      expect((await GET(req(today(), today(), suffix))).status).toBe(400);
    for (const [from, to] of [
      [shiftReviewDate(today(), -90), today()],
      [today(), shiftReviewDate(today(), 1)],
      ["2026-02-30", "2026-03-01"],
    ])
      expect((await GET(req(from, to))).status).toBe(400);
    await db.authSession.deleteMany({ where: { userId: owner } });
    expect((await GET(req(today(), today()))).status).toBe(401);
    await login(owner, true);
    expect((await GET(req(today(), today()))).status).toBe(401);
    expect(state.sign).not.toHaveBeenCalled();
  });
  it("keeps a deletion-blocked photo record distinct from no record", async () => {
    const owner = await account();
    const blocked = await photo(owner, today(), "owner-photo");
    await db.photoDeletion.create({data:{userId:owner,kind:"SNAPSHOT",targetId:blocked.id,s3Key:"owner-photo",scope:"PHOTO_ONLY"}});
    state.sign.mockRejectedValue(new Error("private provider details"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const data = await readSkinReview(owner, { from: today(), to: today() });
    expect(data.days[0].photo?.thumbnailUrl).toBeNull();
    expect(data.days[0].photo?.excerpt.ref.kind).toBe("SNAPSHOT");
    expect(JSON.stringify(log.mock.calls)).not.toContain("private provider details");
  });
  it("saves explicitly chosen records older than the recent-source list and rechecks owner and current content", async () => {
    const owner = await account(),
      other = await account();
    await db.skincareRoutine.create({
      data: { userId: owner, plan: { products: [], am: [], pm: [] } },
    });
    for (let i = 0; i < 35; i++)
      await db.skincareRoutineDay.create({
        data: {
          userId: owner,
          recordDate: new Date(`${shiftReviewDate(today(), -i)}T00:00:00Z`),
          note: `메모 ${i}`,
          amUsed: [],
          pmUsed: [],
        },
      });
    for (let i = 0; i < 35; i++)
      await photo(owner, shiftReviewDate(today(), -i), `recent-photo-${i}`);
    const old = shiftReviewDate(today(), -40);
    const oldPhoto = await photo(owner, old, "old-owner-photo");
    await db.skincareRoutineDay.create({
      data: {
        userId: owner,
        recordDate: new Date(`${old}T00:00:00Z`),
        note: "오래된 선택 메모",
        amUsed: [],
        pmUsed: [],
      },
    });
    const data = await readSkinReview(owner, { from: old, to: old });
    const source = data.days[0].feeling!;
    const oldPhotoSource = data.days[0].photo!.excerpt;
    expect((await consultationSources(owner)).some((s) => s.ref.id === oldPhoto.id)).toBe(false);
    expect((await consultationSources(owner)).some((s) => s.ref.id === old)).toBe(false);
    await mutateConsultation(owner, {
      type: "save",
      revision: 0,
      note: { fields: emptyFields(), excerpts: [source, oldPhotoSource] },
    });
    expect((await readConsultation(owner)).note?.excerpts).toEqual([source, oldPhotoSource]);
    const foreign = await photo(other, old, "foreign");
    await expect(
      mutateConsultation(owner, {
        type: "save",
        revision: 1,
        note: {
          fields: emptyFields(),
          excerpts: [
            { ref: { kind: "SNAPSHOT", id: foreign.id }, title: "피부 기록", text: "위조" },
          ],
        },
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      mutateConsultation(owner, {
        type: "save",
        revision: 1,
        note: { fields: emptyFields(), excerpts: [{ ...source, text: "위조 메모" }] },
      }),
    ).rejects.toMatchObject({ status: 409 });
    await db.skincareRoutineDay.delete({
      where: { userId_recordDate: { userId: owner, recordDate: new Date(`${old}T00:00:00Z`) } },
    });
    await expect(
      mutateConsultation(owner, {
        type: "save",
        revision: 1,
        note: { fields: emptyFields(), excerpts: [{ ...source, title: "새 선택" }] },
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
