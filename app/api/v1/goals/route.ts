import { NextResponse } from "next/server";
import { AuthError, privateHeaders, requireSameOrigin, smallJson } from "@/lib/auth/response";
import { goalsMember, goalsFailure } from "@/lib/goals/http";
import { readGoals, saveGoals } from "@/lib/goals/service";
import { goalMutationSchema } from "@/lib/goals/types";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    return NextResponse.json(
      { success: true, data: await readGoals(await goalsMember(request)) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return goalsFailure(error);
  }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await goalsMember(request);
    const input = goalMutationSchema.safeParse(await smallJson(request, 16384));
    if (!input.success)
      throw new AuthError(
        400,
        "INVALID_GOALS",
        "목표는 최대 3개까지 정할 수 있어요. 목표 이름·날짜·메모와 상태를 확인해 주세요.",
      );
    return NextResponse.json(
      { success: true, data: await saveGoals(userId, input.data) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return goalsFailure(error);
  }
}
