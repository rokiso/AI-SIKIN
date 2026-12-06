import "dotenv/config";
import { randomBytes } from "node:crypto";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { z } from "zod";
import { getPrisma } from "../../lib/prisma";
import { assertLocalDevelopmentDatabase } from "../../lib/database-development";
import { getDatabaseUrl } from "../../lib/server-env";
assertLocalDevelopmentDatabase(getDatabaseUrl());
const path = process.argv[3] ?? "";
if (!/^\/tmp\/sikin-csat-[a-f0-9-]+\.json$/.test(path))
  throw new Error("Invalid isolated fixture path");
const db = getPrisma();
const stateSchema = z.object({ userId: z.uuid() });
let result: unknown;
try {
  if (process.argv[2] === "initialize") {
    const user = await db.user.create({ data: { nickname: "설문 검증 회원" } });
    try {
      await writeFile(path, JSON.stringify({ userId: user.id }), { flag: "wx", mode: 0o600 });
      const token = randomBytes(32).toString("hex");
      await db.authSession.create({
        data: { userId: user.id, sessionToken: token, expiresAt: new Date(Date.now() + 600000) },
      });
      const row = await db.diagnosticSession.create({
        data: {
          userId: user.id,
          status: "COMPLETED",
          surveyAnswers: {},
          axisScores: {},
          report: {
            create: {
              createdAt: new Date(Date.now() - 15 * 86400000),
              baumannType: "OSNW",
              oilinessScore: 50,
              sensitivityScore: 50,
              pigmentationScore: 50,
              elasticityScore: 50,
              summaryText: "설문 검증용 문진 결과",
              aiAuditMetadata: {},
            },
          },
        },
        include: { report: true },
      });
      result = { token, reportId: row.report?.id };
    } catch (error) {
      await db.user.delete({ where: { id: user.id } });
      throw error;
    }
  } else {
    const { userId } = stateSchema.parse(JSON.parse(await readFile(path, "utf8")) as unknown);
    if (process.argv[2] === "read")
      result = await db.csatSurvey.findUnique({
        where: { userId },
        select: { status: true, rating: true, feedbackComment: true, dismissedUntil: true },
      });
    else if (process.argv[2] === "cleanup") {
      await db.user.deleteMany({ where: { id: userId } });
      await unlink(path);
      result = { cleaned: true };
    } else throw new Error("Unknown fixture command");
  }
} finally {
  await db.$disconnect();
}
// Captured only by the parent test, never included in browser traces or reports.
process.stdout.write(JSON.stringify(result));
