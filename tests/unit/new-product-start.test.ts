import { describe, expect, it } from "vitest";
import { sameKindInRoutine } from "@/lib/routine/start";
import type { RoutinePlan } from "@/lib/routine/types";
const selected = {
  id: "selected",
  name: "새 크림",
  kind: "MOISTURIZER" as const,
  startedOn: null,
  note: "",
};
const existing = { ...selected, id: "existing", name: "기존 크림" };
const unplaced = { ...selected, id: "unplaced", name: "배치하지 않은 크림" };
const serum = { ...selected, id: "serum", name: "앰플", kind: "SERUM" as const };
const plan: RoutinePlan = {
  products: [selected, existing, unplaced, serum],
  am: [selected.id, existing.id, serum.id],
  pm: [serum.id],
};
describe("new product kind checks are limited to explicit routine data", () => {
  it("shows other placed same-kind products per period, excluding itself and unplaced products", () => {
    const before = JSON.stringify(plan);
    const matches = sameKindInRoutine(plan, selected.id);
    expect(matches[0].products.map((p) => p.id)).toEqual([existing.id]);
    expect(matches[1].products).toEqual([]);
    expect(JSON.stringify(plan)).toBe(before);
  });
  it("does not infer a shared role or safe ingredient combination from different kinds", () => {
    expect(sameKindInRoutine(plan, serum.id).every((period) => period.products.length === 0)).toBe(
      true,
    );
  });
  it("returns no classification for missing products or OTHER instead of inventing roles", () => {
    expect(sameKindInRoutine(plan, "foreign").every((period) => period.products.length === 0)).toBe(
      true,
    );
    const other: RoutinePlan = {
      products: [
        { ...selected, kind: "OTHER" },
        { ...existing, kind: "OTHER" },
      ],
      am: [existing.id],
      pm: [],
    };
    expect(
      sameKindInRoutine(other, selected.id).every((period) => period.products.length === 0),
    ).toBe(true);
  });
});
