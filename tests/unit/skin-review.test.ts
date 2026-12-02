import { describe, expect, it } from "vitest";
import { reviewRangeSchema, shiftReviewDate, initialReviewRange } from "@/lib/review/types";
import { productExcerpt, snapshotExcerpt } from "@/lib/consultation/excerpts";

describe("review date ranges", () => {
  it("handles KST date keys across leap days and year boundaries", () => {
    expect(shiftReviewDate("2024-03-01", -1)).toBe("2024-02-29");
    expect(initialReviewRange("2026-01-05")).toEqual({ from: "2025-12-23", to: "2026-01-05" });
    expect(
      reviewRangeSchema("2026-12-02").safeParse({ from: "2026-09-04", to: "2026-12-02" }).success,
    ).toBe(true);
  });
  it.each([
    { from: "2026-09-03", to: "2026-12-02" },
    { from: "2026-12-03", to: "2026-12-03" },
    { from: "2026-12-02", to: "2026-12-01" },
    { from: "2026-02-30", to: "2026-03-01" },
    { from: "1899-12-31", to: "1900-01-01" },
    { from: "2026-12-01", to: "2026-12-02", userId: "other" },
  ])("rejects unbounded, invalid or identity-bearing input %j", (range) => {
    expect(reviewRangeSchema("2026-12-02").safeParse(range).success).toBe(false);
  });
});
it("exports only date metadata for photos and never invents product placement history", () => {
  const photo = snapshotExcerpt("00000000-0000-4000-8000-000000000001", "2026-01-01");
  expect(photo.text).toContain("사진·자동 분석 내용은 포함하지 않아요");
  expect(photo.text).not.toMatch(/https?:|점수|개선/);
  const product = productExcerpt({
    id: "00000000-0000-4000-8000-000000000002",
    name: "내 제품",
    kind: "SERUM",
    startedOn: null,
    note: "",
  });
  expect(product.text).toContain("사용 시작일: 기록하지 않음");
  expect(product.text).not.toMatch(/현재 배치:|아침|저녁/);
  expect(product.text).toContain("과거 루틴 배치나 실제 사용 여부를 확인한 기록은 아니에요");
});
