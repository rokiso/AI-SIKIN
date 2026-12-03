import { NextResponse } from "next/server";
import { privateHeaders } from "@/lib/auth/response";
import { goalsMember, goalsFailure } from "@/lib/goals/http";
import { goalActivity } from "@/lib/goals/service";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    return NextResponse.json(
      { success: true, data: await goalActivity(await goalsMember(request)) },
      { headers: privateHeaders },
    );
  } catch (error) {
    return goalsFailure(error);
  }
}
