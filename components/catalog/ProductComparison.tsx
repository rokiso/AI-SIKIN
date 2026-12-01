"use client";
import { useState } from "react";
import Link from "next/link";
import { ProductDetailDialog } from "./ProductDetailDialog";
import {
  comparisonDifferences,
  unitPrice,
  type ComparisonData,
  type ComparisonProduct,
  type InformationSource,
} from "@/lib/catalog/comparison-types";

const fields = [
  { value: "all", label: "모든 항목" },
  { value: "offer", label: "가격·용량" },
  { value: "ingredients", label: "성분·주의" },
  { value: "feel", label: "보습감·제형" },
  { value: "sources", label: "출처·확인일" },
];
const won = (value: number) => `${new Intl.NumberFormat("ko-KR").format(value)}원`;
function sourceList(product: ComparisonProduct) {
  const sources: { source: InformationSource; fields: string[] }[] = [];
  for (const [label, source] of [
    ["가격·용량", product.offer?.source],
    ["주요·주의 성분", product.ingredients?.source],
    ["보습감", product.moisture?.source],
    ["제형", product.texture?.source],
  ] as const) {
    if (!source) continue;
    const existing = sources.find((item) => JSON.stringify(item.source) === JSON.stringify(source));
    if (existing) existing.fields.push(label);
    else sources.push({ source, fields: [label] });
  }
  return sources;
}
export function ProductComparison({ data }: { data: ComparisonData }) {
  const [products, setProducts] = useState(data.products);
  const [activeId, setActiveId] = useState(data.products[0]?.product.id ?? "");
  const [field, setField] = useState("all");
  const [detail, setDetail] = useState<ComparisonProduct | null>(null);
  const [message, setMessage] = useState("");
  const active = products.find((item) => item.product.id === activeId) ?? products[0];
  function remove(id?: string) {
    const next = id ? products.filter((item) => item.product.id !== id) : [];
    setProducts(next);
    setActiveId(next[0]?.product.id ?? "");
    setMessage("비교 선택을 해제했어요.");
    const url = new URL(window.location.href);
    if (next.length) url.searchParams.set("ids", next.map((item) => item.product.id).join(","));
    else url.searchParams.delete("ids");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
    requestAnimationFrame(() =>
      document
        .getElementById(
          next.length ? `compare-product-${next[0].product.id}` : "comparison-empty-heading",
        )
        ?.focus(),
    );
  }
  return (
    <div className="space-y-6 break-words">
      <p className="rounded-2xl bg-primary-50 p-4 text-sm leading-relaxed text-neutral-700">
        {data.demo
          ? "샘플 · 가상 상품 비교예요. 성분 태그는 구성 예시이며 실제 상품 정보·가격·피부 적합성을 뜻하지 않아요. 구매할 수 없어요."
          : "등록된 검토 출처가 있는 항목만 표시해요. 판매 조건과 정보는 바뀔 수 있으니 구매 전 판매처의 최신 표시를 확인해요."}
      </p>
      <p role="status" aria-atomic="true" className="text-sm text-neutral-700">
        {products.length}/3개 선택 · {message || "상품을 바꾸거나 비교 항목을 골라 살펴보세요."}
      </p>
      {!active ? (
        <section className="space-y-3 rounded-2xl border border-neutral-200 p-5">
          <h2 id="comparison-empty-heading" tabIndex={-1} className="text-lg font-semibold">
            아직 비교할 상품이 없어요
          </h2>
          <p className="text-sm leading-relaxed">
            상품 목록에서 같은 종류를 최대 3개 골라 주세요. 확인되지 않은 가격이나 사용감은 비교
            값으로 만들지 않아요.
          </p>
          <Link href="/catalog/products" className="button-primary w-full">
            상품 목록에서 선택하기
          </Link>
        </section>
      ) : (
        <>
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-3 font-semibold">번갈아 볼 상품 선택</legend>
            {products.map((item, index) => (
              <label
                key={item.product.id}
                className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${active.product.id === item.product.id ? "border-primary-700 bg-primary-50" : "border-neutral-200"}`}
              >
                <input
                  id={`compare-product-${item.product.id}`}
                  type="radio"
                  name="compare-product"
                  checked={active.product.id === item.product.id}
                  onChange={() => setActiveId(item.product.id)}
                  className="mt-1 h-5 w-5 shrink-0 accent-primary-700"
                />
                <span className="min-w-0">
                  {index + 1}. {item.product.productName}
                  <span className="mt-1 block text-xs text-neutral-600">
                    {item.categoryName}
                    {data.demo ? " · 샘플" : ""}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <details
            aria-labelledby="comparison-differences-heading"
            className="space-y-3 rounded-2xl bg-surface-muted p-4"
          >
            <summary className="min-h-11 cursor-pointer">
              <h2 id="comparison-differences-heading" className="inline font-semibold">
                차이는 이렇게 읽어봐요
              </h2>
            </summary>
            <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed">
              {comparisonDifferences(products).map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </details>
          <label htmlFor="comparison-field" className="block text-sm font-semibold">
            비교 항목
            <select
              id="comparison-field"
              value={field}
              onChange={(event) => setField(event.target.value)}
              className="mt-2 min-h-12 w-full min-w-0 rounded-xl border border-neutral-300 bg-surface p-3 text-sm"
            >
              {fields.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <article
            aria-labelledby="comparison-product-heading"
            className="space-y-4 rounded-2xl border border-neutral-200 p-4"
          >
            <header className="space-y-2">
              <p className="text-xs text-neutral-600">{active.product.brandName}</p>
              <h2 id="comparison-product-heading" className="text-lg font-semibold">
                {active.product.productName}
              </h2>
              <p className="text-xs text-primary-800">
                {data.demo ? "샘플 · 가상 상품" : active.secondary ? "대체 상품" : "주력 상품"} ·{" "}
                {active.categoryName}
              </p>
            </header>
            <dl className="space-y-4 text-sm leading-relaxed">
              {(field === "all" || field === "offer") && (
                <>
                  <div>
                    <dt className="font-semibold">가격</dt>
                    <dd className="mt-1">
                      {active.offer?.priceKrw ? won(active.offer.priceKrw) : "확인 필요"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold">용량</dt>
                    <dd className="mt-1">
                      {active.offer?.amount && active.offer.unit
                        ? `${new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 4 }).format(active.offer.amount)} ${active.offer.unit}`
                        : "확인 필요"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold">용량당 가격</dt>
                    <dd className="mt-1">{unitPrice(active.offer)}</dd>
                  </div>
                  {active.offer && (
                    <div>
                      <dt className="font-semibold">가격·용량 기준</dt>
                      <dd className="mt-1">
                        {active.offer.packageNote} · 동일 판매 구성의 가격÷용량 기준이에요.
                        배송비·쿠폰·실제 결제 조건은 판매처에서 확인해요.
                      </dd>
                    </div>
                  )}
                </>
              )}
              {(field === "all" || field === "ingredients") && (
                <>
                  <div>
                    <dt className="font-semibold">
                      {data.demo ? "가상 주요 성분 태그 예시" : "주요 성분"}
                    </dt>
                    <dd className="mt-1">
                      {active.ingredients?.names.length
                        ? active.ingredients.names.join(" · ")
                        : "확인 필요"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold">주의할 성분</dt>
                    <dd className="mt-1">
                      {data.demo ? (
                        "확인 필요 · 샘플에서 실제 제품의 주의 성분을 판단하지 않아요."
                      ) : !active.ingredients ? (
                        "확인 필요"
                      ) : active.ingredients.cautions.length ? (
                        <ul className="space-y-2">
                          {active.ingredients.cautions.map((item) => (
                            <li key={item.name}>
                              <strong>{item.name}</strong> · {item.reason}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        "등록된 규칙에서 일치 항목을 찾지 못했어요. 주의 성분이 전혀 없거나 안전하다는 뜻은 아니에요."
                      )}
                    </dd>
                  </div>
                </>
              )}
              {(field === "all" || field === "feel") && (
                <>
                  <div>
                    <dt className="font-semibold">출처에 적힌 보습감</dt>
                    <dd className="mt-1">{active.moisture?.description ?? "확인 필요"}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">출처에 적힌 제형</dt>
                    <dd className="mt-1">{active.texture?.description ?? "확인 필요"}</dd>
                  </div>
                </>
              )}
            </dl>
            {(field === "all" || field === "ingredients") && (
              <p className="text-xs leading-relaxed text-neutral-600">
                주요 성분만으로 함량·배합을 알 수 없어요. 주의 표시는 일반 성분 규칙과 이름을 대조한
                참고이며, 개인의 자극·알레르기·적합성을 판정하지 않아요.
              </p>
            )}
            {(field === "all" || field === "feel") && (
              <p className="text-xs leading-relaxed text-neutral-600">
                제품 이름이나 종류에서 사용감을 추측하지 않아요. 출처의 설명도 실제 개인 반응이나
                피부 적합성을 보장하지 않아요.
              </p>
            )}
            <section
              aria-labelledby="comparison-sources-heading"
              className="space-y-3 border-t border-neutral-200 pt-4"
            >
              <h3 id="comparison-sources-heading" className="font-semibold">
                정보 출처와 확인일
              </h3>
              {sourceList(active).length ? (
                <ul className="space-y-3 text-xs leading-relaxed">
                  {sourceList(active).map(({ source, fields }) => (
                    <li key={JSON.stringify(source)}>
                      <p className="mb-2 font-medium">{fields.join(" · ")} 자료</p>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="button-secondary w-full text-xs"
                      >
                        {source.label} · 출처 열기 (새 창)
                      </a>
                      <p className="mt-2">
                        확인일:{" "}
                        <time dateTime={source.checkedAt}>
                          {new Intl.DateTimeFormat("ko-KR", {
                            timeZone: "Asia/Seoul",
                            dateStyle: "medium",
                          }).format(new Date(source.checkedAt))}
                        </time>
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-neutral-600">
                  확인 필요
                  {data.demo
                    ? " · 가상 상품의 구성 예시예요."
                    : " · 검토 자료가 등록되지 않았어요."}
                </p>
              )}
              <p className="text-xs leading-relaxed text-neutral-600">
                등록된 자료의 확인 시점이며 실시간 검증이나 품질 인증을 뜻하지 않아요. 링크 연결
                확인일로 상품 정보 확인일을 대신하지 않아요.
              </p>
            </section>
            <button
              type="button"
              className="button-secondary w-full"
              onClick={() => setDetail(active)}
            >
              기존 상품 상세·전성분 보기
            </button>
            {!data.demo && active.product.redirectPath && (
              <a
                href={active.product.redirectPath}
                rel="sponsored nofollow noreferrer"
                referrerPolicy="no-referrer"
                className="button-primary w-full"
              >
                구매처 확인
              </a>
            )}
            {active.product.status !== "ACTIVE" && (
              <p className="text-sm">
                {active.product.status === "OUT_OF_STOCK" ? "품절" : "연결 중단"} · 현재 구매 링크를
                제공하지 않아요.
              </p>
            )}
            <button
              type="button"
              className="button-secondary w-full"
              onClick={() => remove(active.product.id)}
            >
              이 상품 비교 해제
            </button>
          </article>
          <button type="button" className="button-secondary w-full" onClick={() => remove()}>
            비교 선택 모두 해제
          </button>
          <Link href="/catalog/products" className="button-secondary w-full">
            상품 목록에서 다시 선택
          </Link>
        </>
      )}
      {detail && (
        <ProductDetailDialog
          product={detail.product}
          secondary={detail.secondary}
          demo={data.demo}
          baumannType={data.baumannType}
          reportId={data.reportId}
          onDismiss={() => setDetail(null)}
        />
      )}
    </div>
  );
}
