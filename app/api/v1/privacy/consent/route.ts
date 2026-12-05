import { AuthError, privateHeaders, requireSameOrigin, smallJson } from "@/lib/auth/response";
import { privacyMember, privacyFailure } from "@/lib/privacy/http";
import {
  getLatestConsentTerms,
  getConsentStatus,
  withdrawPhotoConsent,
} from "@/lib/consent/service";
import { consentRequestMetadata } from "@/lib/server/getClientIp";
import { z } from "zod";
export const dynamic = "force-dynamic";
const withdrawalSchema = z
  .object({
    expectedAccountId: z.string().min(1),
    termsVersion: z.string().min(1).max(40),
    withdraw: z.literal(true),
  })
  .strict();
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await privacyMember();
    const body = withdrawalSchema.safeParse(await smallJson(request));
    if (!body.success)
      throw new AuthError(
        400,
        "INVALID_CONSENT_WITHDRAWAL",
        "철회할 동의 안내를 다시 확인해 주세요.",
      );
    if (body.data.expectedAccountId !== userId)
      throw new AuthError(
        409,
        "PRIVACY_ACCOUNT_CHANGED",
        "로그인 계정이 바뀌었어요. 페이지를 새로고침해 주세요.",
      );
    await withdrawPhotoConsent(
      userId,
      body.data.termsVersion,
      consentRequestMetadata(request.headers),
    );
    return Response.json(
      {
        success: true,
        data: { accountId: userId, status: await getConsentStatus({ kind: "member", userId }) },
      },
      { headers: privateHeaders },
    );
  } catch (error) {
    return privacyFailure(error);
  }
}
export async function GET(request: Request) {
  try {
    const userId = await privacyMember();
    if (new URL(request.url).search)
      throw new AuthError(400, "INVALID_PRIVACY_QUERY", "본인 동의 상태만 확인할 수 있어요.");
    const [terms, status] = await Promise.allSettled([
      getLatestConsentTerms(),
      getConsentStatus({ kind: "member", userId }),
    ]);
    return Response.json(
      {
        success: true,
        data: {
          accountId: userId,
          terms: terms.status === "fulfilled" ? terms.value : null,
          status: status.status === "fulfilled" ? status.value : null,
        },
      },
      { headers: privateHeaders },
    );
  } catch (error) {
    return privacyFailure(error);
  }
}
