import Link from "next/link";
import type { OwnedProduct } from "@/lib/routine/types";
import { cabinetStatuses } from "@/lib/routine/cabinet";

export function OwnedCleanserList({ products }: { products: readonly OwnedProduct[] }) {
  const cleansers = products.filter((product) => product.kind === "CLEANSER");
  return (
    <section
      aria-labelledby="routine-cleansers-heading"
      className="space-y-3 rounded-2xl border border-neutral-200 p-4"
    >
      <h2 id="routine-cleansers-heading" tabIndex={-1} className="text-lg font-semibold">
        내 클렌저 목록
      </h2>
      <p className="text-sm leading-relaxed text-neutral-600">
        루틴에 등록한 보유 제품 중 클렌저만 모아봐요. 별도로 등록하거나 새 제품을 살 필요는 없어요.
        사용 상태는 보관함과 같은 기록이에요.
      </p>
      {!cleansers.length ? (
        <p className="rounded-xl bg-surface-muted p-3 text-sm">
          아직 클렌저로 등록한 제품이 없어요. 이미 쓰는 제품이 있다면 보유 제품의 종류를 확인해
          주세요.
        </p>
      ) : (
        <details className="rounded-xl bg-surface-muted p-3">
          <summary className="min-h-12 cursor-pointer text-sm font-semibold">
            등록한 클렌저 {cleansers.length}개 보기
          </summary>
          <ul aria-label="내 클렌저 목록" className="mt-3 space-y-3 text-sm">
            {cleansers.map((product) => (
              <li key={product.id} className="space-y-1">
                <p className="font-semibold">{product.name}</p>
                <p className="text-neutral-600">
                  보관함 상태 · {cabinetStatuses[product.storage?.status ?? "IN_USE"]}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
      <a href="#routine-products-heading" className="button-secondary w-full">
        기존 보유 제품 등록·수정
      </a>
      <Link href="/catalog/products/cleansing" className="button-secondary w-full">
        세안·클렌징 가이드 보기
      </Link>
    </section>
  );
}
