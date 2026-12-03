import { AuthError, privateHeaders, requireSameOrigin, smallJson } from "@/lib/auth/response";
import { privacyMember, privacyFailure } from "@/lib/privacy/http";
import { selectionSchema } from "@/lib/privacy/types";
import { previewPhoto, checkPrivacyAccount } from "@/lib/privacy/service";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await privacyMember();
    if (new URL(request.url).search)
      throw new AuthError(400, "INVALID_PRIVACY_QUERY", "주소에 사용자를 지정할 수 없어요.");
    const parsed = selectionSchema.safeParse(await smallJson(request));
    if (!parsed.success)
      throw new AuthError(400, "INVALID_PRIVACY_PREVIEW", "선택한 대상과 범위를 확인해 주세요.");
    checkPrivacyAccount(userId, parsed.data.expectedAccountId);
    return Response.json(
      { success: true, data: await previewPhoto(userId, parsed.data.target, parsed.data.scope) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return privacyFailure(error);
  }
}
