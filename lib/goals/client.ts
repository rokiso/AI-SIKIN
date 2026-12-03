import { z } from "zod";
import {
  goalsSchema,
  goalStateSchema,
  goalActivitySchema,
  type SkinGoal,
  type GoalMutation,
} from "./types";
export const goalsTrialKey = "miruvia-goals-trial-v1";
export function readGoalTrial(): SkinGoal[] {
  const raw = sessionStorage.getItem(goalsTrialKey);
  if (!raw) return [];
  if (raw.length > 10000)
    throw new Error(
      "체험 목표를 확인하지 못했어요. 필요한 내용은 복사한 뒤 체험을 비우고 다시 시작해 주세요.",
    );
  return goalsSchema.parse(JSON.parse(raw) as unknown);
}
export function writeGoalTrial(goals: SkinGoal[]) {
  sessionStorage.setItem(goalsTrialKey, JSON.stringify(goalsSchema.parse(goals)));
}
export class GoalsRequestError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  mutation?: GoalMutation,
): Promise<T> {
  try {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      ...(mutation
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(mutation),
          }
        : {}),
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      const error = z
        .object({ error: z.object({ code: z.string(), message: z.string() }) })
        .safeParse(body);
      throw new GoalsRequestError(
        error.success ? error.data.error.code : "GOALS_UNAVAILABLE",
        error.success
          ? error.data.error.message
          : "요청을 처리하지 못했어요. 다시 불러와 확인해 주세요.",
      );
    }
    return z.object({ success: z.literal(true), data: schema }).parse(body).data;
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    if (error instanceof GoalsRequestError) throw error;
    throw new GoalsRequestError(
      "UNCONFIRMED",
      mutation
        ? "저장 결과를 확인하지 못했어요. 입력을 복사해 두고 계정 목표를 다시 불러와 주세요."
        : "계정 내용을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
    );
  }
}
export const loadGoals = (signal: AbortSignal) => request("/api/v1/goals", goalStateSchema, signal);
export const persistGoals = (mutation: GoalMutation, signal: AbortSignal) =>
  request("/api/v1/goals", goalStateSchema, signal, mutation);
export const loadGoalActivity = (signal: AbortSignal) =>
  request("/api/v1/goals/activity", goalActivitySchema, signal);
