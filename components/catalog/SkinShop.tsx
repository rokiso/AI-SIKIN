"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Search,
  ArrowUpRight,
  SlidersHorizontal,
  Droplets,
  FlaskConical,
  Layers3,
  Sun,
  LayoutGrid,
  Package,
} from "lucide-react";
import {
  categories,
  type ProductRecommendationResponse,
  type ProductView,
} from "@/lib/catalog/types";
import {
  getShopDemo,
  describeSkinType,
  skinTypeOptions,
  shoppingConcerns,
  matchesShoppingConcerns,
  type ShoppingSkinType,
  type ShoppingConcern,
} from "@/lib/catalog/shop-demo";
import { ProductIllustration } from "./ProductIllustration";
import { ProductDetailDialog } from "./ProductDetailDialog";
import { comparisonSelection } from "@/lib/catalog/comparison-types";
import { sanitizeProductCopy } from "@/lib/catalog/cosmetic-copy";
const icons = [LayoutGrid, Droplets, FlaskConical, Layers3, Sun];
const filters = [{ category: "ALL", categoryNameKo: "전체" }, ...categories];
export function SkinShop({ data }: { data?: ProductRecommendationResponse }) {
  const [exampleType, setExampleType] = useState("DSNW");
  const [skinType, setSkinType] = useState<ShoppingSkinType>("DRY");
  const [concerns, setConcerns] = useState<ShoppingConcern[]>([]);
  const [category, setCategory] = useState("ALL");
  const [query, setQuery] = useState("");
  const [ingredient, setIngredient] = useState("");
  const [sort, setSort] = useState("recommended");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareMessage, setCompareMessage] = useState("");
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [selected, setSelected] = useState<{ product: ProductView; secondary: boolean } | null>(
    null,
  );
  const demo = !data;
  const catalog = data ?? getShopDemo(exampleType, skinType);
  const products = catalog.categories.flatMap((c) => [
    ...(c.primaryProduct
      ? [
          {
            product: sanitizeProductCopy(c.primaryProduct),
            category: c.category,
            label: c.categoryNameKo,
            secondary: false,
            fallback: false,
          },
        ]
      : []),
    ...(c.secondaryProduct
      ? [
          {
            product: sanitizeProductCopy(c.secondaryProduct),
            category: c.category,
            label: c.categoryNameKo,
            secondary: true,
            fallback: c.isFallbackActive,
          },
        ]
      : []),
  ]);
  const ingredientOptions = [...new Set(products.flatMap((p) => p.product.keyIngredients))].sort();
  const searched = query.normalize("NFKC").toLowerCase().trim();
  const visible = products
    .filter(
      (p) =>
        (category === "ALL" || p.category === category) &&
        matchesShoppingConcerns(p.product.keyIngredients, concerns) &&
        (!ingredient || p.product.keyIngredients.includes(ingredient)) &&
        (!searched ||
          [p.product.productName, p.product.brandName, ...p.product.keyIngredients]
            .join(" ")
            .normalize("NFKC")
            .toLowerCase()
            .includes(searched)),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.product.productName.localeCompare(b.product.productName, "ko")
        : Number(b.fallback) - Number(a.fallback) ||
          Number(a.product.status !== "ACTIVE") - Number(b.product.status !== "ACTIVE") ||
          Number(a.secondary) - Number(b.secondary),
    );
  function reset() {
    setCategory("ALL");
    setQuery("");
    setIngredient("");
    setSort("recommended");
    setConcerns([]);
  }
  const comparisonParams = new URLSearchParams(
    demo ? { demo: "1", type: exampleType, skinType } : { reportId: catalog.reportId },
  );
  if (compareIds.length) comparisonParams.set("ids", compareIds.join(","));
  function toggleComparison(id: string, category: string) {
    const next = comparisonSelection(
      compareIds,
      { id, category },
      products.map((entry) => ({ id: entry.product.id, category: entry.category })),
    );
    setCompareIds(next.ids);
    setCompareMessage(next.message);
    if (next.ids.length) setComparisonOpen(true);
  }
  return (
    <section className="space-y-6" aria-label="피부 타입 맞춤 쇼핑">
      <p className="text-xs leading-relaxed text-neutral-600">
        {demo
          ? "예시 · 가상 상품이에요. 실제 진단·구매 결과가 아닙니다."
          : "내 리포트 기준으로 살펴보는 성분 정보예요."}
      </p>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-4 h-5 w-5 text-neutral-500"
          strokeWidth={1.75}
        />
        <input
          aria-label="상품·브랜드·성분 검색"
          placeholder="상품, 브랜드, 성분을 검색하세요"
          type="search"
          maxLength={100}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-h-14 w-full rounded-xl border border-neutral-300 bg-surface py-3 pl-10 pr-3 text-sm"
        />
      </div>
      <div role="tablist" aria-label="화장품 종류" className="grid grid-cols-5 gap-1">
        {filters.map((filter, i) => {
          const Icon = icons[i];
          return (
            <button
              key={filter.category}
              id={`shop-tab-${filter.category}`}
              type="button"
              role="tab"
              aria-selected={category === filter.category}
              aria-controls="shop-products"
              tabIndex={category === filter.category ? 0 : -1}
              onClick={() => setCategory(filter.category)}
              onKeyDown={(e) => {
                const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
                if (!keys.includes(e.key)) return;
                e.preventDefault();
                const next =
                  e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? filters.length - 1
                      : (i + (e.key === "ArrowRight" ? 1 : -1) + filters.length) % filters.length;
                setCategory(filters[next].category);
                document.getElementById(`shop-tab-${filters[next].category}`)?.focus();
              }}
              className={`flex min-h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-xl px-1 py-2 text-center text-xs ${category === filter.category ? "bg-primary-700 font-semibold text-surface" : "bg-surface-muted text-neutral-700"}`}
            >
              <Icon aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
              <span>
                {filter.categoryNameKo === "자외선 차단제" ? "선케어" : filter.categoryNameKo}
              </span>
            </button>
          );
        })}
      </div>
      <details className="rounded-2xl bg-surface-muted p-4">
        <summary className="disclosure-heading">
          피부 조건 · 상세 필터<span aria-hidden="true">⌄</span>
        </summary>
        <div className="space-y-5 pt-4">
          <div className="space-y-3 rounded-2xl bg-primary-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-neutral-900">내 피부 쇼핑 기준</h2>
              <span className="rounded-lg bg-surface px-2 py-1 text-xs font-medium text-primary-800">
                {demo ? "쇼핑 화면 체험" : "내 리포트 기반"}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-neutral-700">
              {demo
                ? "예시 타입으로 둘러보세요. 가상 상품이며 실제 진단·구매 결과가 아닙니다."
                : "본인 리포트로 고른 제품입니다. 성분을 비교하고 판매처를 확인하세요."}
            </p>
            {demo && (
              <label className="block text-xs font-medium text-primary-800">
                피부 특성
                <select
                  aria-label="피부 특성"
                  value={skinType}
                  className="mt-2 min-h-12 w-full rounded-xl border border-primary-200 bg-surface p-3 text-sm text-neutral-900"
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value !== "DRY" && value !== "OILY" && value !== "COMBINATION") return;
                    setSkinType(value);
                    setCompareIds([]);
                    setCompareMessage("예시 조건이 바뀌어 비교 선택을 비웠어요.");
                    setIngredient("");
                    if (value !== "COMBINATION")
                      setExampleType((old) => (value === "DRY" ? "D" : "O") + old.slice(1));
                  }}
                >
                  <option value="DRY">건성</option>
                  <option value="OILY">지성</option>
                  <option value="COMBINATION">복합성</option>
                </select>
              </label>
            )}
            {demo && skinType === "COMBINATION" && (
              <p className="text-xs leading-relaxed text-neutral-600">
                복합성 조건으로 예시 상품을 둘러보고 있어요. 실제 피부 진단 결과가 아닙니다.
              </p>
            )}
            {demo && skinType !== "COMBINATION" ? (
              <label className="block text-xs font-medium text-primary-800">
                예시 피부 타입
                <select
                  aria-label="예시 피부 타입"
                  value={exampleType}
                  className="mt-2 min-h-12 w-full rounded-xl border border-primary-200 bg-surface p-3 text-sm text-neutral-900"
                  onChange={(e) => {
                    setExampleType(e.target.value);
                    setCompareIds([]);
                    setCompareMessage("예시 조건이 바뀌어 비교 선택을 비웠어요.");
                    setSkinType(e.target.value[0] === "D" ? "DRY" : "OILY");
                    setIngredient("");
                  }}
                >
                  {skinTypeOptions.map((code) => (
                    <option key={code} value={code}>
                      {describeSkinType(code)}
                    </option>
                  ))}
                </select>
              </label>
            ) : !demo ? (
              <p className="rounded-xl bg-surface p-3 text-sm font-medium text-primary-800">
                {describeSkinType(catalog.baumannType)}
              </p>
            ) : null}
            <div>
              <p className="mb-2 text-xs text-neutral-600">
                {demo ? "탐색 성분 예시" : "내 리포트의 추천 성분"}
              </p>
              <ul className="flex flex-wrap gap-2">
                {catalog.recommendedIngredients.map((name) => (
                  <li
                    key={name}
                    className="rounded-lg border border-primary-200 bg-surface px-2 py-1 text-xs text-primary-800"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-neutral-900">관심 고민</legend>
            <div className="flex flex-wrap gap-2">
              {shoppingConcerns.map((concern) => (
                <button
                  key={concern.value}
                  type="button"
                  aria-pressed={concerns.includes(concern.value)}
                  className={
                    concerns.includes(concern.value) ? "button-primary" : "button-secondary"
                  }
                  onClick={() =>
                    setConcerns((old) =>
                      old.includes(concern.value)
                        ? old.filter((value) => value !== concern.value)
                        : [...old, concern.value],
                    )
                  }
                >
                  {concern.label}
                </button>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-neutral-600">
              선택한 고민의 탐색 성분 태그로 상품을 좁혀봅니다. 색소침착·모공 상태를 진단하거나 개선
              효과를 보장하는 기능은 아닙니다.
            </p>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-neutral-600">
              <span className="mb-2 flex items-center gap-1">
                <SlidersHorizontal aria-hidden="true" className="h-3 w-3" />
                성분 필터
              </span>
              <select
                aria-label="성분 필터"
                value={ingredient}
                onChange={(e) => setIngredient(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-neutral-200 bg-surface p-2 text-sm text-neutral-900"
              >
                <option value="">모든 성분</option>
                {ingredientOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-neutral-600">
              <span className="mb-2 block">정렬</span>
              <select
                aria-label="상품 정렬"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-neutral-200 bg-surface p-2 text-sm text-neutral-900"
              >
                <option value="recommended">{demo ? "구성 예시순" : "주력·대체순"}</option>
                <option value="name">상품명순</option>
              </select>
            </label>
          </div>
        </div>
      </details>
      <div
        id="shop-products"
        role="tabpanel"
        aria-labelledby={`shop-tab-${category}`}
        className="space-y-4"
      >
        {category === "SUNSCREEN" && (
          <Link href="/catalog/products/sun-protection" className="button-secondary w-full">
            SPF·PA·사용법 · 자외선 차단 가이드
          </Link>
        )}
        <details
          open={comparisonOpen}
          onToggle={(event) => setComparisonOpen(event.currentTarget.open)}
        >
          <summary className="disclosure-heading">
            상품 비교{compareIds.length > 0 ? ` · ${compareIds.length}개 선택` : ""}
            <span aria-hidden="true">⌄</span>
          </summary>
          <section
            aria-labelledby="comparison-selection-heading"
            className="space-y-3 rounded-2xl border border-primary-200 bg-primary-50 p-4"
          >
            <h2 id="comparison-selection-heading" className="font-semibold text-primary-800">
              화장품 비교 · {compareIds.length}/3개 선택
            </h2>
            <p className="text-xs leading-relaxed text-neutral-700">
              같은 종류끼리 최대 3개 골라요. 정보가 없는 항목은 확인 필요로 표시하며, 가격이나
              함량으로 순위를 정하지 않아요.
            </p>
            <p role="status" aria-atomic="true" className="text-sm leading-relaxed">
              {compareMessage || "상품의 비교에 추가 버튼으로 골라보세요."}
            </p>
            {compareIds.length > 0 && (
              <ul className="space-y-2">
                {compareIds.map((id) => {
                  const entry = products.find((item) => item.product.id === id);
                  return (
                    <li key={id} className="flex items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1">
                        {entry?.product.productName ?? "선택한 상품"}
                      </span>
                      <button
                        type="button"
                        className="button-secondary shrink-0 px-3 text-xs"
                        aria-label={`${entry?.product.productName ?? "상품"} 비교 선택 해제`}
                        onClick={() => {
                          setCompareIds((old) => old.filter((value) => value !== id));
                          setCompareMessage("비교 선택을 해제했어요.");
                        }}
                      >
                        빼기
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <Link
              href={`/catalog/products/compare?${comparisonParams}`}
              className="button-primary w-full"
            >
              선택 상품 비교 열기 ({compareIds.length})
            </Link>
            {compareIds.length > 0 && (
              <button
                type="button"
                className="button-secondary w-full"
                onClick={() => {
                  setCompareIds([]);
                  setCompareMessage("비교 선택을 모두 해제했어요.");
                }}
              >
                비교 선택 모두 해제
              </button>
            )}
          </section>
        </details>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-neutral-900">
            {category === "ALL"
              ? "내 피부 쇼핑 리스트"
              : filters.find((f) => f.category === category)?.categoryNameKo}
          </h3>
          <p role="status" aria-live="polite" className="text-xs text-neutral-600">
            {visible.length}개 {demo ? "상품 예시" : "추천 상품"}
          </p>
        </div>
        {catalog.categories.some((c) => c.isFallbackActive) && !demo && (
          <p className="rounded-xl bg-surface-muted p-3 text-sm text-neutral-700">
            연결이 중단된 주력 상품은 같은 종류의 대체 상품을 먼저 안내합니다.
          </p>
        )}
        {visible.length ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6">
            {visible.map((entry) => (
              <article key={entry.product.id} className="min-w-0 space-y-2">
                <button
                  type="button"
                  onClick={() => setSelected(entry)}
                  className="block w-full overflow-hidden rounded-2xl bg-surface-muted text-left"
                >
                  <span className="sr-only">{entry.product.productName} 상세 보기</span>
                  <span className="block p-2 text-xs font-medium text-primary-800">
                    {demo
                      ? "가상 상품"
                      : entry.fallback
                        ? "대체 추천"
                        : entry.secondary
                          ? "대체 상품"
                          : "주력 상품"}
                  </span>
                  <span className="block aspect-square px-3 pb-3">
                    {entry.product.thumbnailUrl ? (
                      <Image
                        src={entry.product.thumbnailUrl}
                        width={160}
                        height={160}
                        unoptimized
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    ) : demo ? (
                      <ProductIllustration category={entry.category} />
                    ) : (
                      <span className="flex h-full flex-col items-center justify-center gap-2 text-neutral-600">
                        <Package aria-hidden="true" strokeWidth={1.75} className="h-8 w-8" />
                        <span className="text-xs">이미지 준비 중</span>
                      </span>
                    )}
                  </span>
                </button>
                <p className="text-xs leading-relaxed text-neutral-600">
                  {entry.product.brandName}
                </p>
                <h4 className="text-sm font-semibold leading-relaxed text-neutral-900">
                  {entry.product.productName}
                </h4>
                <p className="text-xs font-medium text-neutral-700">
                  {demo ? "체험용 · 판매가 미등록" : "판매가·재고는 구매처에서 확인"}
                </p>
                <p className="text-xs leading-relaxed text-primary-800">
                  {entry.product.keyIngredients.join(" · ")}
                </p>
                {entry.product.status !== "ACTIVE" && (
                  <p className="text-xs font-medium text-neutral-600">
                    {entry.product.status === "OUT_OF_STOCK" ? "품절" : "연결 중단"}
                  </p>
                )}
                <button
                  type="button"
                  className="button-secondary min-h-12 w-full px-2 text-xs"
                  onClick={() => setSelected(entry)}
                >
                  전성분 &amp; 맞춤 성분 분석
                </button>
                <button
                  type="button"
                  aria-pressed={compareIds.includes(entry.product.id)}
                  aria-label={`${entry.product.productName} ${compareIds.includes(entry.product.id) ? "비교에서 빼기" : "비교에 추가"}`}
                  className="button-secondary min-h-12 w-full px-2 text-xs"
                  onClick={() => toggleComparison(entry.product.id, entry.category)}
                >
                  {compareIds.includes(entry.product.id) ? "비교에서 빼기" : "비교에 추가"}
                </button>
                {!demo && entry.product.redirectPath && (
                  <a
                    href={entry.product.redirectPath}
                    className="button-primary flex min-h-12 items-center justify-center gap-1 px-2 text-xs"
                    rel="sponsored nofollow noreferrer"
                    referrerPolicy="no-referrer"
                  >
                    구매처 확인
                    <ArrowUpRight aria-hidden="true" className="h-3 w-3" />
                  </a>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-neutral-200 p-5">
            <h4 className="font-semibold">
              {products.length ? "조건에 맞는 상품이 없어요" : "맞춤 제품을 선별 중이에요"}
            </h4>
            <p className="text-sm leading-relaxed text-neutral-600">
              {products.length
                ? "다른 검색어나 성분을 선택해 보세요."
                : "실제 제품의 성분과 판매처를 확인한 뒤 순차적으로 안내합니다."}
            </p>
            <p className="text-sm text-neutral-700">
              성분 가이드:{" "}
              {catalog.recommendedIngredients.join(" · ") ||
                "전성분과 평소 사용 경험을 함께 확인해 주세요."}
            </p>
            {products.length > 0 && (
              <button type="button" className="button-secondary w-full" onClick={reset}>
                필터 초기화
              </button>
            )}
          </div>
        )}
      </div>
      <div className="space-y-3 border-t border-neutral-200 pt-5">
        <p className="text-xs leading-relaxed text-neutral-600">
          {demo
            ? "지금은 쇼핑 화면 체험입니다. 실제 판매 상품·가격·평점·제휴 링크는 아직 등록되지 않았어요. 예시 타입 선택은 진단 기록을 변경하지 않습니다."
            : "판매처로 이동하며, 제휴 링크를 통한 구매 시 MIRUVIA이 수수료를 받을 수 있습니다. 성분 적합성과 사용감은 개인마다 다르며, 구매 전 전성분과 판매 조건을 확인하세요."}
        </p>
        {demo && (
          <Link href="/diagnostic" className="button-secondary flex items-center justify-center">
            사진 테스트 둘러보기
          </Link>
        )}
      </div>
      {selected && (
        <ProductDetailDialog
          product={selected.product}
          secondary={selected.secondary}
          demo={demo}
          baumannType={catalog.baumannType}
          reportId={demo ? undefined : catalog.reportId}
          onDismiss={() => setSelected(null)}
        />
      )}
    </section>
  );
}
