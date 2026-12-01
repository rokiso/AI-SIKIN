import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { AuthError, privateHeaders, requireSameOrigin, smallJson } from "@/lib/auth/response";
import { readSessionCookies, resolveRequestIdentity } from "@/lib/session/identity";
import { mutationSchema, RoutineRuleError } from "@/lib/routine/types";
import { mutateRoutine, readRoutine } from "@/lib/routine/service";

export const dynamic = "force-dynamic";
async function member(request: Request) {
  const identity = await resolveRequestIdentity(readSessionCookies(await cookies()));
  if (identity.kind !== "member")
    throw new AuthError(
      401,
      "SESSION_REQUIRED",
      "계정 루틴은 로그인 후 저장할 수 있어요. 다시 로그인해 주세요.",
    );
  if (new URL(request.url).search)
    throw new AuthError(400, "INVALID_ROUTINE_INPUT", "사용자나 날짜를 주소로 지정할 수 없어요.");
  return identity.userId;
}
function failure(error: unknown) {
  unstable_rethrow(error);
  if (error instanceof AuthError || error instanceof RoutineRuleError)
    return NextResponse.json(
      { success: false, error: { code: error.code, message: error.message } },
      { status: error.status, headers: privateHeaders },
    );
  console.error("[routine] Private routine request failed");
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "ROUTINE_UNAVAILABLE",
        message: "루틴을 처리하지 못했어요. 연결을 확인하고 다시 불러와 주세요.",
      },
    },
    { status: 503, headers: privateHeaders },
  );
}
export async function GET(request: Request) {
  try {
    return NextResponse.json(
      { success: true, data: await readRoutine(await member(request)) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await member(request);
    const parsed = mutationSchema.safeParse(await smallJson(request, 65536));
    if (!parsed.success)
      throw new AuthError(
        400,
        "INVALID_ROUTINE_INPUT",
        "제품 이름·종류·날짜·메모를 확인해 주세요. 사용자 식별자는 지정할 수 없어요.",
      );
    return NextResponse.json(
      {
        success: true,
        data: await mutateRoutine(userId, parsed.data.revision, parsed.data.command),
      },
      { headers: privateHeaders },
    );
  } catch (error) {
    return failure(error);
  }
}
