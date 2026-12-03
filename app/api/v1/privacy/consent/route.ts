import { AuthError, privateHeaders } from "@/lib/auth/response";
import { privacyMember, privacyFailure } from "@/lib/privacy/http";
import { getLatestConsentTerms, getConsentStatus } from "@/lib/consent/service";
export const dynamic = "force-dynamic";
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
