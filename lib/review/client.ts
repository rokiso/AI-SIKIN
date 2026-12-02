import { z } from "zod";
import { reviewDataSchema } from "./types";
export class ReviewRequestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function loadSkinReview(range: { from: string; to: string }, signal: AbortSignal) {
  try {
    const response = await fetch(`/api/v1/skin-review?${new URLSearchParams(range)}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      cache: "no-store",
      credentials: "same-origin",
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      const error = z.object({ error: z.object({ message: z.string() }) }).safeParse(body);
      throw new ReviewRequestError(
        response.status,
        error.success ? error.data.error.message : "기록을 불러오지 못했어요. 다시 시도해 주세요.",
      );
    }
    return z.object({ success: z.literal(true), data: reviewDataSchema }).parse(body).data;
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    if (error instanceof ReviewRequestError) throw error;
    throw new ReviewRequestError(
      503,
      "기록을 불러오지 못했어요. 연결을 확인하고 기간 보기를 다시 눌러 주세요.",
    );
  }
}
