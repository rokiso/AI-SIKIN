import "server-only";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { AuthError, privateHeaders } from "@/lib/auth/response";
import { readSessionCookies, resolveRequestIdentity } from "@/lib/session/identity";
export async function goalsMember(request: Request) {
  const identity = await resolveRequestIdentity(readSessionCookies(await cookies()));
  if (identity.kind !== "member")
    throw new AuthError(401, "SESSION_REQUIRED", "계정 목표는 로그인 후 이용할 수 있어요.");
  if (new URL(request.url).search)
    throw new AuthError(400, "INVALID_GOAL_QUERY", "사용자나 목표를 주소로 지정할 수 없어요.");
  return identity.userId;
}
export function goalsFailure(error: unknown) {
  unstable_rethrow(error);
  if (error instanceof AuthError)
    return NextResponse.json(
      { success: false, error: { code: error.code, message: error.message } },
      { status: error.status, headers: privateHeaders },
    );
  console.error("[goals] Private goal request failed");
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "GOALS_UNAVAILABLE",
        message: "계정 목표를 처리하지 못했어요. 입력을 복사해 두고 다시 불러와 확인해 주세요.",
      },
    },
    { status: 503, headers: privateHeaders },
  );
}
