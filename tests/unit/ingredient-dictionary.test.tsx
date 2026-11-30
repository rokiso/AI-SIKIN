import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  dictionaryIngredients,
  ingredientRoles,
  searchDictionary,
} from "@/lib/catalog/ingredient-dictionary";
import {
  beneficialIngredientDefinitions,
  defaultIngredientRules,
} from "@/lib/catalog/ingredient-rules";
import { IngredientDictionary } from "@/components/catalog/IngredientDictionary";

afterEach(cleanup);

describe("public ingredient dictionary", () => {
  it("reuses every existing description and caution without fabricating unknown English names", () => {
    expect(dictionaryIngredients).toHaveLength(
      beneficialIngredientDefinitions.length + defaultIngredientRules.length,
    );
    expect(new Set(dictionaryIngredients.map((entry) => entry.id)).size).toBe(
      dictionaryIngredients.length,
    );
    for (const source of beneficialIngredientDefinitions) {
      const entry = dictionaryIngredients.find((item) => item.nameKo === source.nameKo);
      expect(entry?.descriptionKo).toBe(source.functionSummary);
      expect(entry?.aliases).toEqual(source.aliases);
    }
    for (const source of defaultIngredientRules) {
      const entry = dictionaryIngredients.find((item) => item.nameKo === source.standardName);
      expect(entry?.descriptionKo).toBe(source.descriptionKo);
      expect(entry?.cautionKo).toBe(source.reasonKo);
      expect(entry?.englishName).toBe(source.inciName);
    }
    expect(
      dictionaryIngredients.find((item) => item.nameKo === "세라마이드")?.englishName,
    ).toBeNull();
  });

  it.each([
    ["  pAnThEnOl  ", "판테놀"],
    ["판 테 놀", "판테놀"],
    ["ＳＬＳ", "소듐라우릴설페이트"],
    ["alcohol denat.", "변성알코올"],
    ["Parfum", "향료"],
    ["salicylic-acid", "살리실릭애씨드"],
    ["Hyaluronic Acid", "히알루론산"],
  ])("finds verified names and aliases for %s", (query, name) => {
    expect(searchDictionary(query, "all").map((entry) => entry.nameKo)).toEqual([name]);
  });

  it("combines role and query, and distinguishes missing information from a negative safety finding", () => {
    expect(searchDictionary("Panthenol", "moisture").map((entry) => entry.nameKo)).toEqual([
      "판테놀",
    ]);
    expect(searchDictionary("Panthenol", "pigment")).toEqual([]);
    expect(searchDictionary("Cetearyl Alcohol", "all")).toEqual([]);
    expect(searchDictionary("retinol", "all")).toEqual([]);
    expect(searchDictionary("---", "all")).toEqual([]);
    expect(searchDictionary("  ", "all")).toHaveLength(dictionaryIngredients.length);
    expect(searchDictionary("세라마이드", "all").map((entry) => entry.nameKo)).toEqual([
      "세라마이드",
      "세라마이드엔피",
    ]);
    expect(searchDictionary("Ceramide NP", "all").map((entry) => entry.nameKo)).toEqual([
      "세라마이드엔피",
    ]);
    for (const role of ingredientRoles)
      expect(searchDictionary("", role.value).length).toBeGreaterThan(0);
  });

  it("recovers from an incompatible role filter and restores keyboard input focus", () => {
    render(<IngredientDictionary />);
    const input = screen.getByRole("searchbox", { name: "성분 이름 검색" });
    fireEvent.change(input, { target: { value: "Panthenol" } });
    expect(
      within(screen.getByRole("list", { name: "성분 검색 결과" })).getAllByRole("listitem"),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole("radio", { name: "색소 관리" }));
    expect(screen.getByRole("heading", { name: "일치하는 성분이 없어요" })).toBeDefined();
    expect(screen.getByText(/아직 사전에 등록되지 않은 성분일 수도/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "전체 성분 다시 보기" }));
    expect(input).toBe(document.activeElement);
    expect(screen.getByRole("status").textContent).toContain(
      `${dictionaryIngredients.length}개 성분 · 전체`,
    );
    expect(screen.getByRole("radio", { name: "전체" })).toHaveProperty("checked", true);
  });
});
