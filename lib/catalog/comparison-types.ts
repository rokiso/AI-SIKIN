import { z } from "zod";
import type { ProductView } from "./types";
import { assertIngredientCopy, baumannTypeSchema } from "./ingredient-rules";
import { containsProhibitedCosmeticClaim } from "@/lib/shared/cosmeticComplianceFilter";

export const informationUrlSchema = z
  .url()
  .max(2048)
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) &&
      !/\.(invalid|local|localhost)$/i.test(url.hostname)
    );
  });
export const informationSourceSchema = z
  .object({
    label: z.string().trim().min(1).max(120),
    url: informationUrlSchema,
    checkedAt: z.iso.datetime().refine((value) => Date.parse(value) <= Date.now()),
  })
  .strict();
export type InformationSource = z.infer<typeof informationSourceSchema>;
const description = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .refine((value) => {
    try {
      assertIngredientCopy(value);
      return !containsProhibitedCosmeticClaim(value);
    } catch {
      return false;
    }
  });
export const reviewedOfferSchema = z
  .object({
    priceKrw: z.number().int().positive().max(1_000_000_000).nullable(),
    amount: z.number().min(0.0001).multipleOf(0.0001).max(1_000_000).nullable(),
    unit: z.enum(["mL", "g"]).nullable(),
    packageNote: z.string().trim().min(1).max(100),
    source: informationSourceSchema,
  })
  .strict()
  .refine(
    (value) =>
      (value.amount === null) === (value.unit === null) &&
      (value.priceKrw !== null || value.amount !== null),
  );
export const reviewedDescriptionSchema = z
  .object({ description, source: informationSourceSchema })
  .strict();
export const comparisonInputSchema = z
  .object({
    offer: reviewedOfferSchema.optional(),
    moisture: reviewedDescriptionSchema.optional(),
    texture: reviewedDescriptionSchema.optional(),
  })
  .strict();
export const ingredientReviewSchema = z
  .object({ fingerprint: z.string().regex(/^[a-f0-9]{64}$/), source: informationSourceSchema })
  .strict();
export const comparisonQuerySchema = z
  .object({
    ids: z
      .string()
      .max(110)
      .optional()
      .transform((value) => (value ? value.split(",") : []))
      .pipe(
        z
          .array(z.uuid())
          .max(3)
          .refine((ids) => new Set(ids).size === ids.length),
      ),
    reportId: z.uuid().optional(),
    demo: z.literal("1").optional(),
    type: baumannTypeSchema.optional(),
    skinType: z.enum(["DRY", "OILY", "COMBINATION"]).optional(),
  })
  .strict()
  .refine((value) =>
    value.demo
      ? !value.reportId
      : !value.type && !value.skinType && (value.ids.length === 0 || Boolean(value.reportId)),
  );
export type ComparisonQuery = z.infer<typeof comparisonQuerySchema>;
export interface ComparisonProduct {
  product: ProductView;
  category: string;
  categoryName: string;
  secondary: boolean;
  ingredients: {
    names: string[];
    cautions: { name: string; reason: string }[];
    source: InformationSource | null;
  } | null;
  offer: z.infer<typeof reviewedOfferSchema> | null;
  moisture: z.infer<typeof reviewedDescriptionSchema> | null;
  texture: z.infer<typeof reviewedDescriptionSchema> | null;
}
export interface ComparisonData {
  products: ComparisonProduct[];
  demo: boolean;
  baumannType: string;
  reportId?: string;
}
export function comparisonSelection(
  ids: string[],
  candidate: { id: string; category: string },
  products: { id: string; category: string }[],
) {
  if (ids.includes(candidate.id))
    return { ids: ids.filter((id) => id !== candidate.id), message: "비교 선택을 해제했어요." };
  if (ids.length >= 3)
    return { ids, message: "최대 3개까지 비교할 수 있어요. 먼저 선택한 상품을 빼주세요." };
  if (ids.some((id) => products.find((item) => item.id === id)?.category !== candidate.category))
    return {
      ids,
      message: "같은 종류끼리 비교할 수 있어요. 다른 종류를 고르려면 비교 선택을 먼저 비워주세요.",
    };
  return { ids: [...ids, candidate.id], message: "비교할 상품에 추가했어요." };
}
export function unitPrice(offer: ComparisonProduct["offer"]): string {
  if (!offer || offer.priceKrw === null || offer.amount === null || !offer.unit) return "확인 필요";
  const value = offer.priceKrw / offer.amount;
  const price =
    value < 0.01
      ? "0.01원 미만"
      : `약 ${new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 }).format(value)}원`;
  return `1${offer.unit}당 ${price}`;
}
export function comparisonDifferences(products: ComparisonProduct[]): string[] {
  if (products.length < 2) return ["두 개 이상 고르면 확인된 항목의 차이를 살펴볼 수 있어요."];
  const notes: string[] = [];
  const offers = products.flatMap((item) => (item.offer ? [item.offer] : []));
  if (new Set(offers.map((item) => item.unit).filter(Boolean)).size > 1)
    notes.push(
      "g과 mL는 같은 단위가 아니에요. 밀도 정보 없이 서로 바꾸거나 용량당 가격을 같은 기준으로 비교하지 않아요.",
    );
  else if (new Set(offers.map((item) => item.amount).filter((value) => value !== null)).size > 1)
    notes.push(
      "확인된 용량이 서로 달라요. 표시 가격뿐 아니라 같은 단위의 용량당 가격과 판매 구성을 함께 살펴봐요.",
    );
  if (new Set(offers.map((item) => item.priceKrw).filter((value) => value !== null)).size > 1)
    notes.push(
      "등록된 가격에 차이가 있어요. 가격은 품질 점수가 아니며, 판매 구성·확인일·실제 판매 조건을 함께 확인해요.",
    );
  const known = products.flatMap((item) => (item.ingredients ? [item.ingredients.names] : []));
  if (known.length > 1 && new Set(known.map((names) => [...names].sort().join("|"))).size > 1)
    notes.push(
      "표시된 주요 성분 이름이 달라요. 다른 표기가 같은 성분일 수도 있고, 주요 성분 목록에 없다고 전성분에 없는 것은 아니에요.",
    );
  notes.push(
    "성분의 함량·배합이나 개인 반응을 이 비교만으로 알 수는 없어요. 비싼 가격이나 높은 함량만으로 우승 제품을 정하지 않아요.",
  );
  if (products.some((item) => !item.offer || !item.ingredients || !item.moisture || !item.texture))
    notes.push(
      "확인 필요 항목은 아직 근거가 부족하다는 뜻이에요. 장점이나 안전하다는 표시가 아니에요.",
    );
  return notes;
}
