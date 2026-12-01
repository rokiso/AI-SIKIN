import { describe, it, expect } from "vitest";
import { emptyFields, formatNote, noteSchema, mutationSchema } from "@/lib/consultation/types";

describe("consultation observations and explicit excerpts", () => {
  it("keeps observations and questions separate and exports only selected content", () => {
    const note = noteSchema.parse({
      fields: {
        ...emptyFields(),
        onset: "지난주쯤",
        circumstances: "세안 후 당김",
        questions: "횟수를 줄일까요?",
      },
      excerpts: [],
    });
    const text = formatNote(note);
    expect(text).toContain("[관찰·기억] 불편했던 상황과 관찰한 사실\n세안 후 당김");
    expect(text).toContain("[궁금한 점] 상담에서 물어볼 질문\n횟수를 줄일까요?");
    expect(text).toContain("포함한 기록 없음");
    expect(text).not.toContain("undefined");
    expect(text).toContain("원인·질환을 판단한 결과가 아닙니다");
  });
  it("rejects unknown owner selectors, duplicates, malformed and excessive excerpts", () => {
    const excerpt = {
      ref: { kind: "FEELING", id: "2026-12-01" },
      title: "내 느낌",
      text: "따가웠음",
    };
    const note = { fields: emptyFields(), excerpts: [excerpt] };
    expect(noteSchema.safeParse(note).success).toBe(true);
    for (const value of [
      { ...note, excerpts: [excerpt, excerpt] },
      { ...note, userId: "foreign" },
      { ...note, fields: { ...emptyFields(), onset: "x".repeat(201) } },
      { ...note, excerpts: [{ ...excerpt, ref: { kind: "FEELING", id: "2026-02-30" } }] },
    ])
      expect(noteSchema.safeParse(value).success).toBe(false);
    expect(
      mutationSchema.safeParse({ type: "save", revision: 0, note, userId: "foreign" }).success,
    ).toBe(false);
    expect(mutationSchema.safeParse({ type: "clear", revision: -1 }).success).toBe(false);
  });
});
