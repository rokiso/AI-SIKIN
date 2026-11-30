import { z } from "zod";
import { getKstDate } from "@/lib/dashboard/date";
import {
  emptyDay,
  emptyPlan,
  routineDataSchema,
  routineResponseSchema,
  type RoutineCommand,
  type RoutineData,
} from "./types";

export const trialKey = "miruvia-routine-trial-v1";
export function emptyRoutine(today: string): RoutineData {
  return {
    plan: emptyPlan(),
    day: emptyDay(),
    today,
    revision: 0,
    recentNotes: [],
    snapshotRecorded: false,
  };
}
export function readTrial(): RoutineData | null {
  const raw = sessionStorage.getItem(trialKey);
  if (!raw) return null;
  if (raw.length > 30000) throw new Error("Trial data too large");
  const value = routineDataSchema.parse(JSON.parse(raw) as unknown);
  const today = getKstDate();
  return {
    ...value,
    today,
    day: value.today === today ? value.day : emptyDay(),
    snapshotRecorded: false,
  };
}
const failureSchema = z.object({
  error: z.object({ code: z.string().max(100), message: z.string().max(1000) }),
});
export class RoutineRequestError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export async function routineRequest(
  signal: AbortSignal,
  mutation?: { revision: number; command: RoutineCommand },
): Promise<RoutineData> {
  try {
    const response = await fetch("/api/v1/routine", {
      method: mutation ? "POST" : "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      ...(mutation
        ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(mutation) }
        : {}),
    });
    const value: unknown = await response.json();
    if (!response.ok) {
      const parsed = failureSchema.safeParse(value);
      throw new RoutineRequestError(
        parsed.success ? parsed.data.error.code : "UNAVAILABLE",
        parsed.success
          ? parsed.data.error.message
          : "루틴 요청을 처리하지 못했어요. 다시 불러와 주세요.",
      );
    }
    return routineResponseSchema.parse(value).data;
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    if (error instanceof RoutineRequestError) throw error;
    throw new RoutineRequestError(
      "UNCONFIRMED",
      mutation
        ? "저장 결과를 확인하지 못했어요. 입력 내용은 그대로 두었어요. 다시 불러와 저장 여부를 확인한 뒤 진행해 주세요."
        : "루틴을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
    );
  }
}
