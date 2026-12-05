import "server-only";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { AuthError, privateHeaders } from "@/lib/auth/response";
import { readSessionCookies, resolveRequestIdentity } from "@/lib/session/identity";
import { UploadError } from "@/lib/diagnostic/upload-types";
export async function privacyMember() {
  const identity = await resolveRequestIdentity(readSessionCookies(await cookies()));
  if (identity.kind !== "member")
    throw new AuthError(
      401,
      "PRIVACY_SESSION_REQUIRED",
      "내 사진 관리는 로그인 후 이용할 수 있어요.",
    );
  return identity.userId;
}
export function privacyFailure(error: unknown) {
  unstable_rethrow(error);
  if (error instanceof AuthError || error instanceof UploadError)
    return Response.json(
      { success: false, error: { code: error.code, message: error.message } },
      { status: error.status, headers: privateHeaders },
    );
  console.error("[photo-privacy] Private request unavailable");
  return Response.json(
    {
      success: false,
      error: {
        code: "PRIVACY_UNAVAILABLE",
        message: "처리 결과를 확인하지 못했어요. 완료로 판단하지 말고 목록을 다시 확인해 주세요.",
      },
    },
    { status: 503, headers: privateHeaders },
  );
}
