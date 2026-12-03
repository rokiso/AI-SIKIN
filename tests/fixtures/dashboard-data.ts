import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { getPrisma } from "../../lib/prisma";
import { getDatabaseUrl } from "../../lib/server-env";
import { assertLocalDevelopmentDatabase } from "../../lib/database-development";
import { createGuestSession } from "../../lib/session/guest-proof";

const action = process.argv[2];
const statePath = resolve(process.argv[3] ?? "");
if (!/^\/tmp\/sikin-dashboard-fixture-[a-f0-9-]+\.json$/.test(statePath)) throw new Error("Invalid local fixture state path");
assertLocalDevelopmentDatabase(getDatabaseUrl());
const prisma = getPrisma();
const fixtureState = z.object({ userIds: z.array(z.string().uuid()), diagnosticIds: z.array(z.string().uuid()) });

function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

async function initialize() {
  const userIds: string[] = [];
  const diagnosticIds: string[] = [];
  try {
    const member = await prisma.user.create({ data: { nickname: "대시보드 검증 회원" } });
    const stranger = await prisma.user.create({ data: { nickname: "별도 소유권 검증 회원" } });
    userIds.push(member.id, stranger.id);
    const token = randomBytes(32).toString("hex");
    const expiredToken = randomBytes(32).toString("hex");
    const revokedToken = randomBytes(32).toString("hex");
    await prisma.authSession.create({ data: { userId: member.id, sessionToken: token, expiresAt: new Date(Date.now() + 86_400_000) } });
    await prisma.authSession.create({ data: { userId: member.id, sessionToken: expiredToken, expiresAt: new Date(Date.now() - 60_000) } });
    const revoked = await prisma.authSession.create({ data: { userId: member.id, sessionToken: revokedToken, expiresAt: new Date(Date.now() + 86_400_000) } });
    await prisma.authSession.delete({ where: { id: revoked.id } });
    const guest = createGuestSession();

    async function diagnostic(data: { userId?: string; guestDeviceId?: string; baumannType: string; summaryText: string; recommendedIngredients: string[]; createdAt: Date }) {
      const session = await prisma.diagnosticSession.create({
        data: {
          userId: data.userId,
          guestDeviceId: data.guestDeviceId,
          status: "COMPLETED",
          surveyAnswers: { fixture: true },
          axisScores: { oiliness: 60, sensitivity: 70, pigmentation: 30, elasticity: 40 },
          createdAt: data.createdAt,
          report: { create: { baumannType: data.baumannType, oilinessScore: 60, sensitivityScore: 70, pigmentationScore: 30, elasticityScore: 40, summaryText: data.summaryText, recommendedIngredients: data.recommendedIngredients, cautionIngredients: ["검증용 주의 성분"], aiAuditMetadata: { fixture: true } } },
        },
        include: { report: true },
      });
      diagnosticIds.push(session.id);
      return session.report?.id;
    }

    const memberReportId = await diagnostic({ userId: member.id, baumannType: "OSNW", summaryText: "회원 소유 피부 관리 요약입니다.", recommendedIngredients: ["판테놀", "세라마이드"], createdAt: new Date(Date.now() - 3_600_000) });
    const guestReportId = await diagnostic({ guestDeviceId: guest.guestDeviceId, baumannType: "DSPT", summaryText: "서명 게스트 소유 피부 관리 요약입니다.", recommendedIngredients: ["병풀추출물"], createdAt: new Date(Date.now() - 1_800_000) });
    const strangerReportId = await diagnostic({ userId: stranger.id, guestDeviceId: guest.guestDeviceId, baumannType: "ORNT", summaryText: "다른 사용자에게 귀속된 비공개 요약입니다.", recommendedIngredients: ["접근 차단 검증 성분"], createdAt: new Date() });
    await writeFile(statePath, JSON.stringify({ userIds, diagnosticIds }), { flag: "wx", mode: 0o600 });
    return { memberId: member.id, strangerId: stranger.id, token, expiredToken, revokedToken, guestId: guest.guestDeviceId, guestProof: guest.proof, memberReportId, guestReportId, strangerReportId, recordDate: today() };
  } catch (error) {
    if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    if (diagnosticIds.length) await prisma.diagnosticSession.deleteMany({ where: { id: { in: diagnosticIds } } });
    throw error;
  }
}

async function readState() {
  return fixtureState.parse(JSON.parse(await readFile(statePath, "utf8")) as unknown);
}

let result: unknown;
try {
  if (action === "initialize") result = await initialize();
  else if (action === "record") {
    const state = await readState();
    const userId = state.userIds[0];
    if (!userId) throw new Error("Fixture member is missing");
    const recordDate = today();
    await prisma.dailySnapshot.upsert({
      where: { uq_user_daily_snapshot: { userId, recordDate: new Date(`${recordDate}T00:00:00.000Z`) } },
      create: { userId, recordDate: new Date(`${recordDate}T00:00:00.000Z`), s3Key: "test-only-dashboard-snapshot", feedbackComment: "오늘의 검증용 피부 피드백입니다.", feedbackSource: "AI", hydrationLevel: "BALANCED", soothingLevel: "HIGH", sebumLevel: "LOW" },
      update: {},
    });
    result = { recorded: true, recordDate };
  } else if (action === "review") {
    const state = await readState();
    const [userId, otherId] = state.userIds;
    if (!userId || !otherId) throw new Error("Missing local review fixture owners");
    const date = today();
    const offset = (n: number) =>
      new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
    const oldDate = offset(-45),
      productId = randomUUID();
    await prisma.skincareRoutine.create({
      data: {
        userId,
        revision: 1,
        plan: {
          products: [
            {
              id: productId,
              name: "기록을 살펴볼 보습제",
              kind: "MOISTURIZER",
              startedOn: oldDate,
              note: "사용자가 등록한 날짜",
            },
            {
              id: randomUUID(),
              name: "시작일 모르는 제품",
              kind: "TONER",
              startedOn: null,
              note: "",
            },
          ],
          am: [productId],
          pm: [productId],
        },
      },
    });
    for (let i = 0; i < 40; i++)
      await prisma.skincareRoutineDay.create({
        data: {
          userId,
          recordDate: new Date(`${offset(-i)}T00:00:00Z`),
          amUsed: [],
          pmUsed: [],
          note: `최근 느낌 메모 ${i}`,
        },
      });
    await prisma.skincareRoutineDay.create({
      data: {
        userId,
        recordDate: new Date(`${oldDate}T00:00:00Z`),
        amUsed: [productId],
        pmUsed: [],
        note: "오래된 느낌 메모: 세안 뒤 당김",
      },
    });
    await prisma.skincareRoutine.create({
      data: { userId: otherId, plan: { products: [], am: [], pm: [] } },
    });
    await prisma.skincareRoutineDay.create({
      data: {
        userId: otherId,
        recordDate: new Date(`${oldDate}T00:00:00Z`),
        amUsed: [],
        pmUsed: [],
        note: "다른 계정의 비공개 메모",
      },
    });
    for (const owner of [userId, otherId])
      await prisma.dailySnapshot.create({
        data: {
          userId: owner,
          recordDate: new Date(`${oldDate}T00:00:00Z`),
          s3Key: owner === userId ? "synthetic-review-own-photo" : "synthetic-review-foreign-photo",
          feedbackComment: "AI_SCORE_NEVER_INCLUDED",
          feedbackSource: "AI",
          hydrationLevel: "HIGH",
          soothingLevel: "HIGH",
          sebumLevel: "LOW",
        },
      });
    const otherToken = randomBytes(32).toString("hex");
    await prisma.authSession.create({ data: { userId: otherId, sessionToken: otherToken, expiresAt: new Date(Date.now() + 600000) } });
    result = { today: date, oldDate, productId, otherToken };
  } else if (action === "privacy") {
    const state = await readState();
    const [userId, otherId] = state.userIds;
    if(!userId || !otherId) throw new Error("Missing privacy fixture owners");
    const date=today();
    const own=await prisma.dailySnapshot.create({data:{userId,recordDate:new Date(date+"T00:00:00Z"),s3Key:`daily-snapshots/snp-${randomUUID()}.jpg`,feedbackComment:"개인정보 검증용 별도 관리 안내"}});
    const foreign=await prisma.dailySnapshot.create({data:{userId:otherId,recordDate:new Date(date+"T00:00:00Z"),s3Key:`daily-snapshots/snp-${randomUUID()}.jpg`,feedbackComment:"다른 계정 비공개 안내"}});
    await prisma.consultationNote.create({data:{userId,content:{fields:{onset:"",circumstances:"",changes:"",questions:"상담 노트에 남길 질문"},excerpts:[{ref:{kind:"SNAPSHOT",id:own.id},title:`${date} 피부 사진 기록`,text:`${date}에 피부 사진을 기록했어요. 사진 외관은 촬영 환경에 따라 달라질 수 있어요.`}]}}});
    const upload=await prisma.imageUploadSession.create({data:{userId,s3Key:`raw-faces/${randomUUID()}.jpg`,mimeType:"image/jpeg",fileSizeBytes:100000,expiresAt:new Date(0),status:"UPLOADED"}});
    const otherToken=randomBytes(32).toString("hex");await prisma.authSession.create({data:{userId:otherId,sessionToken:otherToken,expiresAt:new Date(Date.now()+600000)}});
    result={photoId:own.id,foreignId:foreign.id,uploadId:upload.id,date,otherToken};
  } else if (action === "cleanup") {
    const state = await readState();
    await prisma.user.deleteMany({ where: { id: { in: state.userIds } } });
    await prisma.diagnosticSession.deleteMany({ where: { id: { in: state.diagnosticIds } } });
    await unlink(statePath);
    result = { cleaned: true };
  } else throw new Error("Unknown local fixture command");
} finally {
  await prisma.$disconnect();
}

// Only the parent test process captures this output. Never log it to reports.
process.stdout.write(JSON.stringify(result));
