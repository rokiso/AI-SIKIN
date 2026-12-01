"use client";
import Link from "next/link";
export default function ComparisonError({ reset }: { reset: () => void }) {
  return (
    <section role="alert" className="space-y-4 rounded-2xl border border-neutral-200 p-5">
      <h1 className="text-lg font-semibold">비교 정보를 불러오지 못했어요</h1>
      <p className="text-sm leading-relaxed">
        연결을 확인한 뒤 다시 시도해 주세요. 확인되지 않은 값을 채워 표시하지 않았어요.
      </p>
      <button type="button" onClick={reset} className="button-secondary w-full">
        비교 정보 다시 불러오기
      </button>
      <Link href="/catalog/products" className="button-secondary w-full">
        상품 목록으로 돌아가기
      </Link>
    </section>
  );
}
