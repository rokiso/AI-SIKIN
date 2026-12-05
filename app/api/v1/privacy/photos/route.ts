import { z } from "zod";
import { AuthError, privateHeaders, requireSameOrigin, smallJson } from "@/lib/auth/response";
import { privacyMember, privacyFailure } from "@/lib/privacy/http";
import { photoInventory, checkPrivacyAccount } from "@/lib/privacy/service";
import { processPhotoDeletionQueue, requestPhotoDeletion } from "@/lib/privacy/deletion-queue";
import { kindSchema, deleteInputSchema } from "@/lib/privacy/types";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    const userId = await privacyMember();
    const params = new URL(request.url).searchParams;
    const parsed = z
      .object({ kind: kindSchema, cursor: z.string().min(1).max(100).optional() })
      .strict()
      .safeParse(Object.fromEntries(params));
    if (!parsed.success || [...params.keys()].some((k) => params.getAll(k).length > 1))
      throw new AuthError(400, "INVALID_PRIVACY_QUERY", "목록 요청을 확인해 주세요.");
    return Response.json(
      {
        success: true,
        data: await photoInventory(userId, parsed.data.kind, parsed.data.cursor ?? null),
      },
      { headers: privateHeaders },
    );
  } catch (error) {
    return privacyFailure(error);
  }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    if (new URL(request.url).search)
      throw new AuthError(400, "INVALID_PRIVACY_QUERY", "삭제 요청 주소를 확인해 주세요.");
    const userId = await privacyMember();
    const input = deleteInputSchema.safeParse(await smallJson(request));
    if (!input.success)
      throw new AuthError(
        400,
        "INVALID_PRIVACY_DELETE",
        "선택한 대상과 삭제 범위를 다시 확인해 주세요.",
      );
    const data = input.data;
    checkPrivacyAccount(userId, data.expectedAccountId);
    if (data.type === "process") {
      const result = await processPhotoDeletionQueue(userId);
      return Response.json(
        { success: true, data: { accountId: userId, ...result } },
        { headers: privateHeaders },
      );
    }
    const result = await requestPhotoDeletion(userId, data);
    return Response.json(
      { success: true, data: result },
      {
        status: result.deleted ? 200 : 202,
        headers: privateHeaders,
      },
    );
  } catch (error) {
    return privacyFailure(error);
  }
}
