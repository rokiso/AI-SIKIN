import { z } from "zod";
export class PrivacyRequestError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export async function privacyRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  body?: unknown,
): Promise<T> {
  try {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    const value: unknown = await response.json();
    if (!response.ok) {
      const error = z
        .object({ error: z.object({ code: z.string(), message: z.string() }) })
        .safeParse(value);
      throw new PrivacyRequestError(
        error.success ? error.data.error.code : "PRIVACY_UNAVAILABLE",
        error.success
          ? error.data.error.message
          : "처리 결과를 확인하지 못했어요. 목록을 다시 불러와 주세요.",
      );
    }
    return z.object({ success: z.literal(true), data: schema }).parse(value).data;
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    if (error instanceof PrivacyRequestError) throw error;
    throw new PrivacyRequestError(
      "UNCONFIRMED",
      "처리 결과를 확인하지 못했어요. 삭제 완료로 판단하지 말고 목록과 대기 중인 삭제를 다시 확인해 주세요.",
    );
  }
}
