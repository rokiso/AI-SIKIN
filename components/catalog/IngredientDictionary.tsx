"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import {
  dictionaryIngredients,
  dictionaryScopeNotice,
  ingredientRoles,
  searchDictionary,
  type IngredientRoleFilter,
} from "@/lib/catalog/ingredient-dictionary";
import { ingredientRegulatoryNotice } from "@/lib/catalog/ingredient-rules";

export function IngredientDictionary() {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<IngredientRoleFilter>("all");
  useEffect(() => {
    function revealLinkedIngredient() {
      const hash = window.location.hash.slice(1);
      const ingredient = dictionaryIngredients.find(
        (item) => item.id === hash || encodeURIComponent(item.id) === hash,
      );
      if (!ingredient) return;
      const target = document.getElementById(ingredient.id);
      const disclosure = target?.closest("details");
      if (target && disclosure) {
        disclosure.open = true;
        target.scrollIntoView({ block: "start" });
      }
    }
    // Next.js client navigation does not reliably reveal a fragment in closed details.
    revealLinkedIngredient();
    window.addEventListener("hashchange", revealLinkedIngredient);
    return () => window.removeEventListener("hashchange", revealLinkedIngredient);
  }, []);
  const matches = searchDictionary(query, role);
  const roleLabel = ingredientRoles.find((item) => item.value === role)?.label ?? "전체";
  function reset() {
    setQuery("");
    setRole("all");
    input.current?.focus();
  }
  return (
    <div className="space-y-6 break-keep">
      <div className="space-y-3 rounded-2xl border border-primary-200 bg-primary-50 p-4 text-sm leading-relaxed text-neutral-700">
        <p>{dictionaryScopeNotice}</p>
        <p className="text-xs">
          역할은 살펴보기 위한 관리 목적 분류이며, 제품 효능이나 나에게 맞는 정도를 평가한 점수가
          아니에요.
        </p>
      </div>
      <div className="space-y-2">
        <label htmlFor="dictionary-query" className="block text-sm font-semibold text-neutral-900">
          성분 이름 검색
        </label>
        <div className="relative">
          <Search
            aria-hidden="true"
            size={18}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-600"
          />
          <input
            ref={input}
            id="dictionary-query"
            type="search"
            value={query}
            maxLength={100}
            onChange={(event) => setQuery(event.currentTarget.value)}
            aria-describedby="dictionary-search-help"
            placeholder="예: 판테놀, Panthenol, SLS"
            className="min-h-12 w-full rounded-xl border border-neutral-300 bg-surface py-3 pl-10 pr-3 text-sm text-neutral-900"
          />
        </div>
        <p id="dictionary-search-help" className="text-xs leading-relaxed text-neutral-600">
          한글명·등록된 영문명·다른 표기로 검색해요. 대소문자와 띄어쓰기가 달라도 찾아볼 수 있어요.
        </p>
      </div>
      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-neutral-900">역할별로 살펴보기</legend>
        <div className="flex flex-wrap gap-2">
          {[{ value: "all", label: "전체" } as const, ...ingredientRoles].map((option) => (
            <label
              key={option.value}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${role === option.value ? "border-primary-700 bg-primary-50 text-primary-800" : "border-neutral-200 bg-surface text-neutral-700"}`}
            >
              <input
                type="radio"
                name="dictionary-role"
                value={option.value}
                checked={role === option.value}
                onChange={() => setRole(option.value)}
                className="h-4 w-4 accent-primary-700"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" aria-atomic="true" className="text-sm font-medium text-neutral-700">
          {matches.length}개 성분 · {roleLabel}
        </p>
        {(query || role !== "all") && (
          <button type="button" onClick={reset} className="button-secondary">
            검색·필터 초기화
          </button>
        )}
      </div>
      {!matches.length ? (
        <section
          aria-labelledby="dictionary-empty-heading"
          className="space-y-3 rounded-2xl border border-neutral-200 bg-surface-muted p-5"
        >
          <h2 id="dictionary-empty-heading" className="text-base font-semibold text-neutral-900">
            일치하는 성분이 없어요
          </h2>
          <p className="text-sm leading-relaxed text-neutral-700">
            검색어와 역할 필터를 바꿔 보세요. 아직 사전에 등록되지 않은 성분일 수도 있어요.
          </p>
          <button type="button" className="button-primary w-full" onClick={reset}>
            전체 성분 다시 보기
          </button>
        </section>
      ) : (
        <section aria-labelledby="dictionary-results-heading" className="space-y-3">
          <h2 id="dictionary-results-heading" className="text-lg font-semibold text-neutral-900">
            성분 목록
          </h2>
          <p className="text-xs leading-relaxed text-neutral-600">
            이름을 누르면 역할·살펴볼 상황·주의점을 펼쳐볼 수 있어요.
          </p>
          <ul aria-label="성분 검색 결과" className="space-y-3">
            {matches.map((ingredient) => (
              <li key={ingredient.id}>
                <details className="group rounded-2xl border border-neutral-200 bg-surface">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-neutral-900">
                        {ingredient.nameKo}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-neutral-600">
                        {ingredient.englishName ?? "영문 표기 확인 필요 · 성분군"}
                      </span>
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      size={18}
                      strokeWidth={1.75}
                      className="shrink-0 text-neutral-600 group-open:rotate-180"
                    />
                  </summary>
                  <div
                    id={ingredient.id}
                    className="scroll-mt-24 space-y-4 px-4 pb-5 text-sm leading-relaxed text-neutral-700"
                  >
                    <p className="text-xs font-medium text-primary-700">
                      {ingredient.roles
                        .map((value) => ingredientRoles.find((item) => item.value === value)?.label)
                        .join(" · ")}
                    </p>
                    <div>
                      <h3 className="font-semibold text-neutral-900">어떤 역할인가요?</h3>
                      <p className="mt-1">{ingredient.descriptionKo}</p>
                    </div>
                    <div>
                      <h3 className="font-semibold text-neutral-900">어떤 상황에서 살펴볼까요?</h3>
                      <p className="mt-1">{ingredient.considerationKo}</p>
                    </div>
                    <div className="rounded-xl bg-surface-muted p-3">
                      <h3 className="font-semibold text-neutral-900">사용 시 무엇을 주의할까요?</h3>
                      <p className="mt-1">{ingredient.cautionKo}</p>
                    </div>
                    {ingredient.aliases.length > 0 && (
                      <p className="text-xs text-neutral-600">
                        다른 표기: {ingredient.aliases.join(" · ")}
                      </p>
                    )}
                    <p className="text-xs text-neutral-600">{ingredientRegulatoryNotice}</p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-xs leading-relaxed text-neutral-600">
        현재 등록된 대표 성분은 {dictionaryIngredients.length}개예요. 사전에 없다는 이유만으로
        효과가 없거나 위험한 성분이라는 뜻은 아니에요. 완제품의 공식 전성분·표시와 사용법을 함께
        확인해요.
      </p>
    </div>
  );
}
