import { NextResponse } from "next/server";
import { AuthError, privateHeaders, requireSameOrigin, smallJson } from "@/lib/auth/response";
import { csatMember, csatFailure } from "@/lib/diagnostic/csat-http";
import { csatActionSchema } from "@/lib/diagnostic/csat-types";
import { recordCsatAction } from "@/lib/diagnostic/csat-service";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await csatMember(request);
    const parsed = csatActionSchema.safeParse(await smallJson(request));
    if (!parsed.success)
      throw new AuthError(
        400,
        "INVALID_CSAT_PAYLOAD",
        "평점은 1~5점, 의견은 100자 이내로 입력해 주세요. 요청 내용도 확인해 주세요.",
      );
    return NextResponse.json(
      { success: true, data: await recordCsatAction(userId, parsed.data) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return csatFailure(error);
  }
}
