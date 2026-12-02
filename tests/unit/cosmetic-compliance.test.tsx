import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import {
  sanitizeCosmeticCopy,
  containsProhibitedCosmeticClaim,
  SAFE_COSMETIC_COPY,
} from "@/lib/shared/cosmeticComplianceFilter";
import { sanitizeProductCopy } from "@/lib/catalog/cosmetic-copy";
import type { ProductView } from "@/lib/catalog/types";
import { ProductCard } from "@/components/catalog/ProductCard";
import {
  MedicalDisclaimerNotice,
  medicalNotices,
} from "@/components/layout/MedicalDisclaimerNotice";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("promotional cosmetic copy", () => {
  it.each([
    "여드름 치료에 좋아요",
    "완 치 하는 성분",
    "치\u200b유 효과",
    "질병 예 방",
    "의 약 품 수준",
    "피부 처방 크림",
    "뛰어난 약효",
    "항염 치료",
  ])("withholds medical claim %s without inventing a benefit", (text) => {
    const result = sanitizeCosmeticCopy(text);
    expect(result.sanitizedText).toBe(SAFE_COSMETIC_COPY);
    expect(result.hadProhibitedTerms).toBe(true);
    expect(result.matchedTerms.length).toBeGreaterThan(0);
    expect(containsProhibitedCosmeticClaim(result.sanitizedText)).toBe(false);
    expect(sanitizeCosmeticCopy(result.sanitizedText).sanitizedText).toBe(result.sanitizedText);
  });
  it.each([
    "글리세린과 판테놀로 보습 관리를 살펴봐요.",
    "용량당 가격을 확인하면 절약 효과를 비교할 수 있어요.",
    "지금 쓰는 제품의 사용법을 확인해 주세요.",
  ])("preserves ordinary non-medical text: %s", (text) => {
    expect(sanitizeCosmeticCopy(text)).toEqual({
      sanitizedText: text,
      hadProhibitedTerms: false,
      matchedTerms: [],
    });
  });
  it("rejects invalid input without coercion and limits oversized input", () => {
    for (const text of [
      undefined,
      null,
      3,
      {
        toString: () => {
          throw Error("not text");
        },
      },
    ])
      expect(sanitizeCosmeticCopy(text).sanitizedText).toBe("");
    expect(sanitizeCosmeticCopy("가".repeat(20_001))).toMatchObject({
      sanitizedText: SAFE_COSMETIC_COPY,
      matchedTerms: ["INPUT_LIMIT"],
    });
  });
  it("never returns the original if normalization fails", () => {
    vi.spyOn(String.prototype, "normalize").mockImplementation(() => {
      throw Error("failure");
    });
    expect(sanitizeCosmeticCopy("민감한 원문 치료 주장")).toEqual({
      sanitizedText: SAFE_COSMETIC_COPY,
      hadProhibitedTerms: true,
      matchedTerms: ["FILTER_ERROR"],
    });
  });
});

const product: ProductView = {
  id: "00000000-0000-4000-8000-000000000201",
  brandName: "가상 브랜드",
  productName: "일상 보습 제품",
  recommendationReason: "피부 완치 효과",
  keyIngredients: ["판테놀", "질병 예방"],
  thumbnailUrl: null,
  status: "ACTIVE",
  redirectPath: "/api/v1/catalog/redirect?productId=00000000-0000-4000-8000-000000000201",
};
it("filters client product copy, preserves identifiers/links and never mutates its source", () => {
  const before = structuredClone(product);
  const safe = sanitizeProductCopy(product);
  expect(safe).toMatchObject({
    id: product.id,
    redirectPath: product.redirectPath,
    productName: product.productName,
    keyIngredients: ["판테놀"],
    recommendationReason: SAFE_COSMETIC_COPY,
  });
  expect(product).toEqual(before);
  render(<ProductCard product={product} />);
  expect(screen.getByRole("article").textContent).not.toMatch(/완치|질병 예방/);
  expect(screen.getByRole("link", { name: /구매처 확인/ }).getAttribute("href")).toBe(
    product.redirectPath,
  );
});

describe("permanent medical notice", () => {
  it.each(["diagnostic", "procedure", "cosmetic", "all"] as const)(
    "renders %s without a hiding control",
    (variant) => {
      render(<MedicalDisclaimerNotice compact variant={variant} />);
      const aside = screen.getByRole("complementary", { name: "진단 전 안내" });
      expect(aside.textContent).toContain(medicalNotices.diagnostic);
      if (variant === "procedure" || variant === "all")
        expect(aside.textContent).toContain("소개·알선·유인하지 않으며");
      if (variant === "cosmetic" || variant === "all")
        expect(aside.textContent).toContain(medicalNotices.cosmetic);
      expect(aside.getAttribute("aria-hidden")).toBeNull();
      expect(aside.querySelector("button, details, input")).toBeNull();
      expect(aside.className).not.toMatch(/hidden|sr-only|opacity-0/);
    },
  );
});
