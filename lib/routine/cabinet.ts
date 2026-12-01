import { z } from "zod";

export const cabinetStatuses = {
  IN_USE: "사용 중",
  FINISHED: "사용 완료",
  STOPPED: "사용 중단",
} as const;
export const cabinetInfoSchema = z
  .object({
    openedOn: z.iso.date().nullable(),
    expiresOn: z.iso.date().nullable(),
    periodAfterOpening: z
      .object({ amount: z.number().int().min(1).max(3650), unit: z.enum(["MONTHS", "DAYS"]) })
      .strict()
      .refine((value) => value.unit !== "MONTHS" || value.amount <= 120)
      .nullable(),
    storageNote: z.string().trim().max(300),
    status: z.enum(["IN_USE", "FINISHED", "STOPPED"]),
  })
  .strict();
export type CabinetInfo = z.infer<typeof cabinetInfoSchema>;
export const emptyCabinetInfo = (): CabinetInfo => ({
  openedOn: null,
  expiresOn: null,
  periodAfterOpening: null,
  storageNote: "",
  status: "IN_USE",
});
export function isProductInUse(product: { storage?: CabinetInfo }) {
  return !product.storage || product.storage.status === "IN_USE";
}
export function openingPeriodLabel(period: CabinetInfo["periodAfterOpening"]) {
  return period
    ? `${period.amount}${period.unit === "MONTHS" ? "개월" : "일"} · 제품 표시 기준`
    : "확인 필요";
}
export const cabinetSafetyNotice =
  "표시 기한이 남았다는 이유만으로 안전하다고 단정할 수 없어요. 제품에 적힌 사용·보관 방법과 변색·냄새·제형 변화 등 상태를 함께 확인해요. 이상하거나 사용 후 불편하다면 날짜만 믿고 계속 쓰지 말고 제조·판매처 또는 의료진에게 문의해요.";
