import { productKinds, type OwnedProduct } from "@/lib/routine/types";
import type { Excerpt } from "./types";

export function productExcerpt(product: OwnedProduct): Excerpt {
  return {
    ref: { kind: "PRODUCT", id: product.id },
    title: `등록 제품 · ${product.name}`,
    text: [
      productKinds[product.kind],
      `사용 시작일: ${product.startedOn ?? "기록하지 않음"}`,
      "현재 등록 정보이며 과거 루틴 배치나 실제 사용 여부를 확인한 기록은 아니에요.",
      product.note,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
export const feelingExcerpt = (date: string, note: string): Excerpt => ({
  ref: { kind: "FEELING", id: date },
  title: `느낌 메모 · ${date}`,
  text: note,
});
export const snapshotExcerpt = (id: string, date: string): Excerpt => ({
  ref: { kind: "SNAPSHOT", id },
  title: `피부 기록 · ${date}`,
  text: "이 날짜에 피부 사진을 기록했어요. 사진·자동 분석 내용은 포함하지 않아요.",
});
