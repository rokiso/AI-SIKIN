import { AuthError, privateHeaders } from "@/lib/auth/response";
import { privacyMember, privacyFailure } from "@/lib/privacy/http";
import { privateSnapshotImage } from "@/lib/privacy/service";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const userId = await privacyMember();
    if (new URL(request.url).search)
      throw new AuthError(400, "INVALID_PRIVACY_QUERY", "사진 주소를 확인해 주세요.");
    const image = await privateSnapshotImage(userId, (await context.params).id);
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        ...privateHeaders,
        "Content-Type": image.contentType,
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Disposition": "inline",
      },
    });
  } catch (error) {
    return privacyFailure(error);
  }
}
