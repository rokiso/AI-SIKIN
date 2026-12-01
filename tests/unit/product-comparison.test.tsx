import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
vi.mock("server-only", () => ({}));
import {
  comparisonDifferences,
  comparisonInputSchema,
  comparisonQuerySchema,
  comparisonSelection,
  unitPrice,
  type ComparisonProduct,
} from "@/lib/catalog/comparison-types";
import { ingredientReview, reviewedComparisonFacts } from "@/lib/catalog/comparison-facts";
import { defaultIngredientRules } from "@/lib/catalog/ingredient-rules";
import { ProductComparison } from "@/components/catalog/ProductComparison";

const source = {
  label: "검증용 공개 자료",
  url: "https://seller.example.com/products/item",
  checkedAt: "2026-01-01T00:00:00Z",
};
const offer = {
  priceKrw: 12000,
  amount: 100,
  unit: "mL" as const,
  packageNote: "한 병 기준",
  source,
};
afterEach(cleanup);
function entry(name = "상품 이름"): ComparisonProduct {
  return {
    product: {
      id: randomUUID(),
      productName: name,
      brandName: "등록 브랜드",
      thumbnailUrl: null,
      keyIngredients: ["판테놀"],
      recommendationReason: "등록",
      status: "ACTIVE",
      redirectPath: null,
    },
    category: "TONER",
    categoryName: "토너",
    secondary: false,
    offer,
    ingredients: null,
    moisture: null,
    texture: null,
  };
}
describe("evidence-based cosmetic comparison", () => {
  it("enforces same-kind maximum three, duplicates and explicit removal", () => {
    const pool = [1, 2, 3, 4].map(() => ({ id: randomUUID(), category: "TONER" })),
      different = { id: randomUUID(), category: "CREAM" };
    let ids: string[] = [];
    for (const item of pool.slice(0, 3)) ids = comparisonSelection(ids, item, pool).ids;
    expect(ids).toHaveLength(3);
    expect(comparisonSelection(ids, pool[3], pool).ids).toEqual(ids);
    expect(comparisonSelection([pool[0].id], different, [...pool, different]).ids).toEqual([
      pool[0].id,
    ]);
    expect(comparisonSelection(ids, pool[0], pool).ids).toHaveLength(2);
    expect(
      comparisonQuerySchema.safeParse({ ids: pool.map((item) => item.id).join(","), demo: "1" })
        .success,
    ).toBe(false);
    expect(
      comparisonQuerySchema.safeParse({ ids: [pool[0].id, pool[0].id].join(","), demo: "1" })
        .success,
    ).toBe(false);
    expect(comparisonQuerySchema.safeParse({ ids: pool[0].id }).success).toBe(false);
    expect(
      comparisonQuerySchema.safeParse({ ids: pool[0].id, demo: "1", reportId: randomUUID() })
        .success,
    ).toBe(false);
  });
  it("never substitutes link-check dates or product names for missing verified facts", () => {
    const legacy = {
      productName: "수분 가득 젤 크림",
      fullIngredients: "정제수, 판테놀",
      keyIngredients: ["판테놀"],
      comparisonFacts: null,
      lastCheckedAt: new Date(),
    };
    expect(reviewedComparisonFacts(legacy, defaultIngredientRules)).toEqual({
      offer: null,
      ingredients: null,
      moisture: null,
      texture: null,
    });
    expect(unitPrice(null)).toBe("확인 필요");
    expect(unitPrice({ ...offer, amount: null, unit: null })).toBe("확인 필요");
  });
  it("ties ingredient review to current content, reuses exact aliases and keeps caution coverage honest", () => {
    const product = {
      fullIngredients: "정제수, Panthenol, Fragrance",
      keyIngredients: ["판테놀", "미확인성분"],
      comparisonFacts: {},
    };
    const reviewed = {
      ...product,
      comparisonFacts: { offer, ingredients: ingredientReview(product, source) },
    };
    const facts = reviewedComparisonFacts(reviewed, defaultIngredientRules);
    expect(facts.ingredients?.names).toEqual(["판테놀"]);
    expect(facts.ingredients?.cautions.some((item) => item.name === "향료")).toBe(true);
    expect(
      reviewedComparisonFacts(
        { ...reviewed, fullIngredients: "정제수, 판테놀" },
        defaultIngredientRules,
      ).ingredients,
    ).toBeNull();
    expect(
      reviewedComparisonFacts({ ...reviewed, keyIngredients: ["바뀐표시"] }, defaultIngredientRules)
        .ingredients,
    ).toBeNull();
    expect(
      reviewedComparisonFacts({ ...reviewed, fullIngredients: "정제수" }, defaultIngredientRules)
        .offer,
    ).toEqual(offer);
  });
  it("rejects unsafe, future and invalid fact values independently", () => {
    const product = {
      fullIngredients: "정제수",
      keyIngredients: [],
      comparisonFacts: {
        offer: { ...offer, source: { ...source, url: "not a URL" } },
        texture: { description: "젤 제형", source },
        moisture: {
          description: "촉촉한 사용감",
          source: { ...source, checkedAt: "2999-01-01T00:00:00Z" },
        },
      },
    };
    const facts = reviewedComparisonFacts(product, defaultIngredientRules);
    expect(facts.offer).toBeNull();
    expect(facts.moisture).toBeNull();
    expect(facts.texture?.description).toBe("젤 제형");
    for (const amount of [0, -1, Infinity])
      expect(comparisonInputSchema.safeParse({ offer: { ...offer, amount } }).success).toBe(false);
    expect(
      comparisonInputSchema.safeParse({ moisture: { description: "피부염 치료", source } }).success,
    ).toBe(false);
    expect(comparisonInputSchema.safeParse({ winner: "high price" }).success).toBe(false);
  });
  it("calculates paired-package unit prices without cross-unit conversion or winner scores", () => {
    expect(unitPrice(offer)).toBe("1mL당 약 120원");
    expect(unitPrice({ ...offer, priceKrw: 1, amount: 10000 })).toContain("0.01원 미만");
    const first = entry(),
      second = {
        ...entry("다른 상품"),
        offer: { ...offer, amount: 50, unit: "g" as const, priceKrw: 25000 },
      };
    const summary = comparisonDifferences([first, second]).join(" ");
    expect(summary).toContain("밀도 정보 없이");
    expect(summary).toContain("가격은 품질 점수가 아니며");
    expect(summary).toContain("확인 필요");
    expect(Object.keys(first)).not.toContain("score");
  });
  it("switches product and field, exposes sources, removes selection and recovers to the empty state", () => {
    const first = entry("첫 상품"),
      second = entry("다음 상품");
    window.history.replaceState(null, "", "/catalog/products/compare?demo=1");
    render(
      <ProductComparison data={{ products: [first, second], demo: false, baumannType: "DSNW" }} />,
    );
    fireEvent.click(screen.getByRole("radio", { name: /다음 상품/ }));
    expect(screen.getByRole("heading", { name: "다음 상품" })).toBeDefined();
    fireEvent.change(screen.getByRole("combobox", { name: "비교 항목" }), {
      target: { value: "feel" },
    });
    expect(screen.getByText("출처에 적힌 보습감")).toBeDefined();
    expect(screen.queryByText("12,000원")).toBeNull();
    expect(screen.getByRole("link", { name: /검증용 공개 자료/ }).getAttribute("href")).toBe(
      source.url,
    );
    fireEvent.click(screen.getByRole("button", { name: "이 상품 비교 해제" }));
    expect(screen.getAllByRole("radio")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "비교 선택 모두 해제" }));
    expect(screen.getByRole("heading", { name: "아직 비교할 상품이 없어요" })).toBeDefined();
    expect(window.location.search).not.toContain("ids=");
  });
});
