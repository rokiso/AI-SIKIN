import { z } from "zod";
import { stateSchema, excerptSchema, type NoteMutation } from "./types";
const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
export class NoteRequestError extends Error {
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
  mutation?: NoteMutation,
): Promise<T> {
  try {
    const response = await fetch(path, {
      method: mutation ? "POST" : "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      ...(mutation
        ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(mutation) }
        : {}),
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      const err = errorSchema.safeParse(body);
      throw new NoteRequestError(
        err.success ? err.data.error.code : "NOTE_UNAVAILABLE",
        err.success
          ? err.data.error.message
          : "요청을 처리하지 못했어요. 입력을 복사해 두고 다시 불러와 주세요.",
      );
    }
    return z.object({ success: z.literal(true), data: schema }).parse(body).data;
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    if (error instanceof NoteRequestError) throw error;
    throw new NoteRequestError(
      "UNCONFIRMED",
      mutation
        ? "저장 결과를 확인하지 못했어요. 초안은 유지했어요. 입력을 복사해 두고 저장된 노트를 다시 불러와 확인해 주세요."
        : "내용을 불러오지 못했어요. 입력은 유지했어요. 연결을 확인하고 다시 시도해 주세요.",
    );
  }
}
export const loadNote = (signal: AbortSignal) =>
  request("/api/v1/consultation", stateSchema, signal);
export const saveNote = (mutation: NoteMutation, signal: AbortSignal) =>
  request("/api/v1/consultation", stateSchema, signal, mutation);
export const loadSources = (signal: AbortSignal) =>
  request("/api/v1/consultation/sources", z.array(excerptSchema).max(80), signal);
