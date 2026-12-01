import { NextResponse } from "next/server";
import { privateHeaders } from "@/lib/auth/response";
import { consultationMember, consultationFailure } from "@/lib/consultation/http";
import { consultationSources } from "@/lib/consultation/service";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    return NextResponse.json(
      { success: true, data: await consultationSources(await consultationMember(request)) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return consultationFailure(error);
  }
}
