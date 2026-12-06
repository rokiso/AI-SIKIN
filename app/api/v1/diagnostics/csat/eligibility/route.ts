import { NextResponse } from "next/server";
import { privateHeaders } from "@/lib/auth/response";
import { csatMember, csatFailure } from "@/lib/diagnostic/csat-http";
import { checkCsatEligibility } from "@/lib/diagnostic/csat-service";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    return NextResponse.json(
      { success: true, data: await checkCsatEligibility(await csatMember(request)) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return csatFailure(error);
  }
}
