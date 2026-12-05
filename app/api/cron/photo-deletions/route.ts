import { createHash, timingSafeEqual } from "node:crypto";
import { privateHeaders } from "@/lib/auth/response";
import { processPhotoDeletionQueue } from "@/lib/privacy/deletion-queue";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    return Response.json({ success: false }, { status: 503, headers: privateHeaders });
  }
  const expected = createHash("sha256").update(`Bearer ${secret}`).digest();
  const supplied = createHash("sha256")
    .update(request.headers.get("authorization") ?? "")
    .digest();
  if (!timingSafeEqual(expected, supplied) || new URL(request.url).search) {
    return Response.json({ success: false }, { status: 401, headers: privateHeaders });
  }
  try {
    const data = await processPhotoDeletionQueue();
    return Response.json({ success: true, data }, { headers: privateHeaders });
  } catch {
    console.error("[photo-privacy] Scheduled deletion processing unavailable");
    return Response.json({ success: false }, { status: 503, headers: privateHeaders });
  }
}
