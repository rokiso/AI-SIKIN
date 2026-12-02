import { NextResponse } from "next/server";
import { AuthError, privateHeaders } from "@/lib/auth/response";
import { requireSnapshotMember, snapshotFailure } from "@/lib/snapshot/http";
import { readSkinReview } from "@/lib/review/service";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const userId = await requireSnapshotMember();
    const query = new URL(request.url).searchParams;
    if (
      [...query.keys()].some(
        (key) => !["from", "to"].includes(key) || query.getAll(key).length !== 1,
      )
    )
      throw new AuthError(
        400,
        "INVALID_REVIEW_RANGE",
        "기간만 지정할 수 있어요. 날짜를 다시 선택해 주세요.",
      );
    const data = await readSkinReview(userId, Object.fromEntries(query));
    return NextResponse.json({ success: true, data }, { headers: privateHeaders });
  } catch (error) {
    return snapshotFailure(error);
  }
}
