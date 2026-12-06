import "server-only";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { AuthError, privateHeaders } from "@/lib/auth/response";
import { readSessionCookies, resolveRequestIdentity } from "@/lib/session/identity";
import { isCsatEnabled } from "@/lib/server-env";

export async function csatMember(request: Request) {
  const identity = await resolveRequestIdentity(readSessionCookies(await cookies()));
  if (identity.kind !== "member")
    throw new AuthError(401, "SESSION_REQUIRED", "만족도 설문은 로그인 후 이용할 수 있어요.");
  if (new URL(request.url).search)
    throw new AuthError(
      400,
      "INVALID_CSAT_PAYLOAD",
      "설문 주소에 사용자나 결과를 지정할 수 없어요.",
    );
  if (!isCsatEnabled())
    throw new AuthError(
      503,
      "CSAT_DISABLED",
      "만족도 설문을 준비하고 있어요. 나중에 다시 확인해 주세요.",
    );
  return identity.userId;
}
export function csatFailure(error: unknown) {
  unstable_rethrow(error);
  if (error instanceof AuthError)
    return NextResponse.json(
      { success: false, error: { code: error.code, message: error.message } },
      { status: error.status, headers: privateHeaders },
    );
  console.error("[csat] Private survey operation failed");
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "CSAT_UNAVAILABLE",
        message: "만족도 설문을 처리하지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
      },
    },
    { status: 503, headers: privateHeaders },
  );
}
