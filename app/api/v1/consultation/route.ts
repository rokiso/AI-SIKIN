import { NextResponse } from "next/server";
import { AuthError, privateHeaders, requireSameOrigin, smallJson } from "@/lib/auth/response";
import { consultationMember, consultationFailure } from "@/lib/consultation/http";
import { readConsultation, mutateConsultation } from "@/lib/consultation/service";
import { mutationSchema } from "@/lib/consultation/types";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    return NextResponse.json(
      { success: true, data: await readConsultation(await consultationMember(request)) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return consultationFailure(error);
  }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const owner = await consultationMember(request);
    const parsed = mutationSchema.safeParse(await smallJson(request, 65536));
    if (!parsed.success)
      throw new AuthError(
        400,
        "INVALID_NOTE_INPUT",
        "입력 길이와 선택한 기록을 확인해 주세요. 사용자 식별자는 지정할 수 없어요.",
      );
    return NextResponse.json(
      { success: true, data: await mutateConsultation(owner, parsed.data) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return consultationFailure(error);
  }
}
