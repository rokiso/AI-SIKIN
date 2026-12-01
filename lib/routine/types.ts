import { z } from "zod";
import { cabinetInfoSchema, isProductInUse } from "./cabinet";

export const productKinds = {
  CLEANSER: "클렌저",
  TONER: "토너 · 선택 단계",
  SERUM: "앰플·세럼·에센스 · 선택 단계",
  MOISTURIZER: "로션·크림 등 보습제",
  SUNSCREEN: "자외선 차단제",
  OTHER: "기타",
} as const;
export const periodSchema = z.enum(["am", "pm"]);
export type Period = z.infer<typeof periodSchema>;
export const productInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    kind: z.enum(["CLEANSER", "TONER", "SERUM", "MOISTURIZER", "SUNSCREEN", "OTHER"]),
    startedOn: z.iso.date().nullable(),
    note: z.string().trim().max(200),
  })
  .strict();
export const ownedProductSchema = productInputSchema.extend({
  id: z.uuid(),
  storage: cabinetInfoSchema.optional(),
});
export type ProductInput = z.infer<typeof productInputSchema>;
export type OwnedProduct = z.infer<typeof ownedProductSchema>;
export const planSchema = z
  .object({
    products: z.array(ownedProductSchema).max(20),
    am: z.array(z.uuid()).max(20),
    pm: z.array(z.uuid()).max(20),
  })
  .strict()
  .superRefine((plan, ctx) => {
    const ids = new Set(plan.products.map((product) => product.id));
    if (
      ids.size !== plan.products.length ||
      [plan.am, plan.pm].some(
        (order) =>
          new Set(order).size !== order.length ||
          order.some(
            (id) =>
              !ids.has(id) || !isProductInUse(plan.products.find((product) => product.id === id)!),
          ),
      )
    )
      ctx.addIssue({ code: "custom", message: "제품과 배치를 확인해 주세요." });
  });
export type RoutinePlan = z.infer<typeof planSchema>;
export const emptyPlan = (): RoutinePlan => ({ products: [], am: [], pm: [] });
export const daySchema = z
  .object({
    amUsed: z.array(z.uuid()).max(20),
    pmUsed: z.array(z.uuid()).max(20),
    note: z.string().max(500),
  })
  .strict();
export type RoutineDay = z.infer<typeof daySchema>;
export const emptyDay = (): RoutineDay => ({ amUsed: [], pmUsed: [], note: "" });
export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("add"), product: productInputSchema }).strict(),
  z.object({ type: z.literal("edit"), id: z.uuid(), product: productInputSchema }).strict(),
  z.object({ type: z.literal("delete"), id: z.uuid() }).strict(),
  z.object({ type: z.literal("cabinet"), id: z.uuid(), storage: cabinetInfoSchema }).strict(),
  z.object({ type: z.literal("place"), id: z.uuid(), period: periodSchema }).strict(),
  z.object({ type: z.literal("unplace"), id: z.uuid(), period: periodSchema }).strict(),
  z
    .object({
      type: z.literal("move"),
      id: z.uuid(),
      period: periodSchema,
      direction: z.enum(["up", "down"]),
    })
    .strict(),
  z
    .object({
      type: z.literal("check"),
      id: z.uuid(),
      period: periodSchema,
      checked: z.boolean(),
      date: z.iso.date(),
    })
    .strict(),
  z
    .object({ type: z.literal("note"), text: z.string().trim().max(500), date: z.iso.date() })
    .strict(),
  z.object({ type: z.literal("import"), plan: planSchema }).strict(),
]);
export type RoutineCommand = z.infer<typeof commandSchema>;
export const mutationSchema = z
  .object({ revision: z.number().int().min(0).max(2147483646), command: commandSchema })
  .strict();
export const routineDataSchema = z.object({
  plan: planSchema,
  revision: z.number().int().nonnegative(),
  today: z.iso.date(),
  day: daySchema,
  recentNotes: z.array(z.object({ date: z.iso.date(), note: z.string().max(500) })).max(7),
  snapshotRecorded: z.boolean(),
});
export type RoutineData = z.infer<typeof routineDataSchema>;
export const routineResponseSchema = z.object({
  success: z.literal(true),
  data: routineDataSchema,
});

export class RoutineRuleError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function applyRoutineCommand(
  plan: RoutinePlan,
  day: RoutineDay,
  command: RoutineCommand,
  today: string,
  newId: () => string,
): { plan: RoutinePlan; day: RoutineDay } {
  const next = structuredClone(plan),
    nextDay = structuredClone(day);
  if ((command.type === "check" || command.type === "note") && command.date !== today)
    throw new RoutineRuleError(
      409,
      "DAY_CHANGED",
      "한국 날짜가 바뀌었어요. 다시 불러온 뒤 오늘 기록을 확인해 주세요.",
    );
  if (command.type === "add" || command.type === "edit") {
    if (command.product.startedOn && command.product.startedOn > today)
      throw new RoutineRuleError(
        400,
        "INVALID_START_DATE",
        "사용 시작일은 오늘 또는 이전 날짜로 입력해 주세요.",
      );
    if (command.type === "add") {
      if (next.products.length >= 20)
        throw new RoutineRuleError(400, "ROUTINE_LIMIT", "제품은 최대 20개까지 등록할 수 있어요.");
      next.products.push({ ...command.product, id: newId() });
    } else {
      const index = next.products.findIndex((product) => product.id === command.id);
      if (index < 0)
        throw new RoutineRuleError(
          404,
          "PRODUCT_NOT_FOUND",
          "내 루틴에서 제품을 찾지 못했어요. 다시 불러와 주세요.",
        );
      next.products[index] = { ...next.products[index], ...command.product, id: command.id };
    }
  } else if (command.type === "import") {
    if (next.products.length)
      throw new RoutineRuleError(
        409,
        "ROUTINE_NOT_EMPTY",
        "계정에 제품이 있어 체험 내용을 덮어쓰지 않았어요.",
      );
    if (command.plan.products.some((product) => product.startedOn && product.startedOn > today))
      throw new RoutineRuleError(
        400,
        "INVALID_START_DATE",
        "체험 제품의 사용 시작일을 확인해 주세요.",
      );
    if (
      command.plan.products.some(
        (product) => product.storage?.openedOn && product.storage.openedOn > today,
      )
    )
      throw new RoutineRuleError(
        400,
        "INVALID_CABINET_DATA",
        "체험 제품의 개봉일은 오늘 또는 이전 날짜로 입력해 주세요.",
      );
    const ids = new Map(command.plan.products.map((product) => [product.id, newId()]));
    next.products = command.plan.products.map((product) => ({
      ...product,
      id: ids.get(product.id)!,
    }));
    next.am = command.plan.am.map((id) => ids.get(id)!);
    next.pm = command.plan.pm.map((id) => ids.get(id)!);
  } else if (command.type === "note") nextDay.note = command.text;
  else {
    const product = next.products.find((product) => product.id === command.id);
    if (!product)
      throw new RoutineRuleError(
        404,
        "PRODUCT_NOT_FOUND",
        "내 루틴에서 제품을 찾지 못했어요. 다시 불러와 주세요.",
      );
    if (command.type === "cabinet") {
      if (command.storage.openedOn && command.storage.openedOn > today)
        throw new RoutineRuleError(
          400,
          "INVALID_CABINET_DATA",
          "개봉일은 오늘 또는 이전 날짜로 입력해 주세요.",
        );
      product.storage = command.storage;
      if (!isProductInUse(product)) {
        next.am = next.am.filter((id) => id !== command.id);
        next.pm = next.pm.filter((id) => id !== command.id);
      }
    } else if (command.type === "delete") {
      next.products = next.products.filter((product) => product.id !== command.id);
      next.am = next.am.filter((id) => id !== command.id);
      next.pm = next.pm.filter((id) => id !== command.id);
    } else if (command.type === "place") {
      if (!isProductInUse(product))
        throw new RoutineRuleError(
          400,
          "INACTIVE_PRODUCT",
          "완료·중단한 제품은 보관함에서 사용 중으로 바꾼 뒤 필요한 루틴에 직접 배치해 주세요.",
        );
      if (!next[command.period].includes(command.id)) next[command.period].push(command.id);
    } else {
      const order = next[command.period],
        index = order.indexOf(command.id);
      if (index < 0)
        throw new RoutineRuleError(
          404,
          "PRODUCT_NOT_PLACED",
          "이 시간대에 배치된 내 제품을 찾지 못했어요.",
        );
      if (command.type === "unplace")
        next[command.period] = order.filter((id) => id !== command.id);
      else if (command.type === "move") {
        const to = index + (command.direction === "up" ? -1 : 1);
        if (to >= 0 && to < order.length) [order[index], order[to]] = [order[to], order[index]];
      } else {
        const key = command.period === "am" ? "amUsed" : "pmUsed";
        nextDay[key] = command.checked
          ? [...new Set([...nextDay[key], command.id])]
          : nextDay[key].filter((id) => id !== command.id);
      }
    }
  }
  nextDay.amUsed = nextDay.amUsed.filter((id) => next.am.includes(id));
  nextDay.pmUsed = nextDay.pmUsed.filter((id) => next.pm.includes(id));
  return { plan: planSchema.parse(next), day: daySchema.parse(nextDay) };
}

export function repeatedRoles(plan: RoutinePlan, period: Period): string[] {
  const counts = new Map<OwnedProduct["kind"], number>();
  for (const product of plan.products.filter((item) => plan[period].includes(item.id)))
    counts.set(product.kind, (counts.get(product.kind) ?? 0) + 1);
  return [...counts]
    .filter(([kind, count]) => kind !== "OTHER" && count > 1)
    .map(([kind]) => productKinds[kind]);
}
