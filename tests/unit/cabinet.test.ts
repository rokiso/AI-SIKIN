import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cabinetInfoSchema, emptyCabinetInfo, openingPeriodLabel } from "@/lib/routine/cabinet";
import { applyRoutineCommand, emptyDay, planSchema } from "@/lib/routine/types";

describe("cabinet shares the routine product", () => {
  it("keeps old products readable without inferring opening dates or shelf life", () => {
    const id = randomUUID();
    const plan = planSchema.parse({
      products: [
        { id, name: "기존 크림", kind: "MOISTURIZER", startedOn: "2026-01-01", note: "기존 메모" },
      ],
      am: [id],
      pm: [],
    });
    expect(plan.products[0].storage).toBeUndefined();
    expect(emptyCabinetInfo().openedOn).toBeNull();
    expect(emptyCabinetInfo().expiresOn).toBeNull();
    expect(openingPeriodLabel(null)).toBe("확인 필요");
    const updated = applyRoutineCommand(
      plan,
      emptyDay(),
      {
        type: "cabinet",
        id,
        storage: {
          ...emptyCabinetInfo(),
          openedOn: "2026-02-01",
          periodAfterOpening: { amount: 6, unit: "MONTHS" },
        },
      },
      "2026-12-01",
      randomUUID,
    );
    expect(updated.plan.products).toHaveLength(1);
    expect(updated.plan.products[0].id).toBe(id);
    expect(updated.plan.products[0].storage?.expiresOn).toBeNull();
    expect(openingPeriodLabel(updated.plan.products[0].storage!.periodAfterOpening)).toBe(
      "6개월 · 제품 표시 기준",
    );
  });
  it("rejects unknown fields, impossible dates and invalid label periods", () => {
    for (const value of [
      { ...emptyCabinetInfo(), openedOn: "2026-02-30" },
      { ...emptyCabinetInfo(), periodAfterOpening: { amount: 0, unit: "MONTHS" } },
      { ...emptyCabinetInfo(), periodAfterOpening: { amount: 6.5, unit: "MONTHS" } },
      { ...emptyCabinetInfo(), periodAfterOpening: { amount: 121, unit: "MONTHS" } },
      { ...emptyCabinetInfo(), computedSafeUntil: "2027-01-01" },
      { ...emptyCabinetInfo(), ownerId: randomUUID() },
    ])
      expect(cabinetInfoSchema.safeParse(value).success).toBe(false);
    expect(
      cabinetInfoSchema.safeParse({
        ...emptyCabinetInfo(),
        periodAfterOpening: { amount: 7, unit: "DAYS" },
      }).success,
    ).toBe(true);
  });
});
