import type { RoutinePlan } from "./types";

// Product kind is user-entered. It does not establish ingredients, efficacy,
// actual role overlap, or whether combining products is safe.
export function sameKindInRoutine(plan: RoutinePlan, selectedId: string) {
  const product = plan.products.find((item) => item.id === selectedId);
  return (["am", "pm"] as const).map((period) => ({
    period,
    products:
      !product || product.kind === "OTHER"
        ? []
        : plan.products.filter(
            (item) =>
              item.id !== selectedId &&
              item.kind === product.kind &&
              plan[period].includes(item.id),
          ),
  }));
}
