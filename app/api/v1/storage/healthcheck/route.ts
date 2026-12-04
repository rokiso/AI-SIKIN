import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { AuthError, privateHeaders, smallJson } from "@/lib/auth/response";
import {
  authorizeStorageCheck,
  consumeStorageCheckLimit,
  runStorageCheck,
} from "@/lib/storage/healthcheck";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = {
  ...privateHeaders,
  Vary: "Authorization, Origin",
  "X-Content-Type-Options": "nosniff",
  "X-Storage-Check-Version": "2",
};

export async function POST(request: Request) {
  try {
    authorizeStorageCheck(request);
    const input = z
      .object({})
      .strict()
      .safeParse(await smallJson(request, 128));
    if (!input.success)
      throw new AuthError(400, "INVALID_STORAGE_CHECK", "빈 JSON 객체로 요청해 주세요.");
    consumeStorageCheckLimit();
    const data = await runStorageCheck();
    return Response.json(
      { success: data.status === "PASS", data },
      { status: data.status === "PASS" ? 200 : 503, headers },
    );
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AuthError)
      return Response.json(
        { success: false, error: { code: error.code, message: error.message } },
        { status: error.status, headers },
      );
    console.error("[storage-healthcheck] Storage check unavailable");
    return Response.json(
      {
        success: false,
        error: {
          code: "STORAGE_CHECK_UNAVAILABLE",
          message: "저장소 설정과 점검 결과를 확인해 주세요.",
        },
      },
      { status: 503, headers },
    );
  }
}
