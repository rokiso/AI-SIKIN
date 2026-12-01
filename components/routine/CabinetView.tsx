"use client";
import { useState } from "react";
import Link from "next/link";
import {
  cabinetStatuses,
  cabinetSafetyNotice,
  emptyCabinetInfo,
  isProductInUse,
  openingPeriodLabel,
  type CabinetInfo,
} from "@/lib/routine/cabinet";
import { productKinds, type RoutineCommand, type RoutineData } from "@/lib/routine/types";
import { CabinetForm } from "./CabinetForm";

export function CabinetView({
  data,
  busy,
  run,
}: {
  data: RoutineData;
  busy: boolean;
  run: (command: RoutineCommand, message: string, focusId?: string) => Promise<boolean>;
}) {
  const [filter, setFilter] = useState<"ALL" | CabinetInfo["status"]>("ALL");
  const [editing, setEditing] = useState<string | null>(null);
  const products = data.plan.products.filter(
    (product) => filter === "ALL" || (product.storage?.status ?? "IN_USE") === filter,
  );
  function closeEditor(id: string) {
    setEditing(null);
    requestAnimationFrame(() =>
      (
        document.getElementById(`cabinet-edit-${id}`) ??
        document.getElementById("cabinet-filter-ALL")
      )?.focus(),
    );
  }
  return (
    <div className="space-y-6 break-words">
      <details className="rounded-2xl bg-primary-50 p-4 text-sm leading-relaxed">
        <summary className="min-h-11 cursor-pointer font-semibold">
          날짜가 남아도 안전을 보장하지 않아요
        </summary>
        <p className="mt-3">{cabinetSafetyNotice}</p>
      </details>
      <Link href="/routine/start" className="button-secondary w-full">
        새 화장품 시작하기
      </Link>
      <section aria-labelledby="cabinet-list-heading" className="space-y-4">
        <h2 id="cabinet-list-heading" className="text-lg font-semibold">
          루틴과 함께 쓰는 내 제품{" "}
          <span className="text-sm font-normal text-neutral-600">
            {data.plan.products.length}/20
          </span>
        </h2>
        <p className="text-sm leading-relaxed text-neutral-600">
          같은 제품을 다시 등록하지 않아요. 아래 정보는 루틴의 제품과 함께 저장돼요. 새 제품은
          루틴에서 한 번만 등록해 주세요.
        </p>
        <Link href="/routine#routine-products-heading" className="button-secondary w-full">
          루틴에서 제품 등록·수정하기
        </Link>
        {!data.plan.products.length ? (
          <div className="space-y-3 rounded-2xl border border-neutral-200 p-5">
            <h3 className="font-semibold">아직 보관할 제품이 없어요</h3>
            <p className="text-sm leading-relaxed">
              루틴에 지금 가진 제품 하나를 등록하면 여기에도 나타나요. 새 제품을 살 필요는 없어요.
            </p>
          </div>
        ) : (
          <>
            <fieldset className="min-w-0">
              <legend className="mb-3 text-sm font-semibold">제품 상태 필터</legend>
              <div className="flex flex-wrap gap-2">
                {(["ALL", "IN_USE", "FINISHED", "STOPPED"] as const).map((value) => (
                  <label
                    key={value}
                    className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${filter === value ? "border-primary-700 bg-primary-50" : "border-neutral-200"}`}
                  >
                    <input
                      id={`cabinet-filter-${value}`}
                      type="radio"
                      name="cabinet-filter"
                      checked={filter === value}
                      onChange={() => setFilter(value)}
                      className="h-5 w-5 accent-primary-700"
                    />
                    {value === "ALL" ? "전체" : cabinetStatuses[value]}
                  </label>
                ))}
              </div>
            </fieldset>
            <p role="status" aria-atomic="true" className="text-sm text-neutral-600">
              {products.length}개 제품 · {filter === "ALL" ? "전체" : cabinetStatuses[filter]}
            </p>
            {!products.length && (
              <div className="space-y-3 rounded-xl bg-surface-muted p-4">
                <h3 className="font-semibold">이 상태의 제품은 없어요</h3>
                <button
                  type="button"
                  className="button-secondary w-full"
                  onClick={() => {
                    setFilter("ALL");
                    requestAnimationFrame(() =>
                      document.getElementById("cabinet-filter-ALL")?.focus(),
                    );
                  }}
                >
                  전체 제품 보기
                </button>
              </div>
            )}
            <ul aria-label="내 보관함 제품" className="space-y-4">
              {products.map((product) => {
                const info = product.storage ?? emptyCabinetInfo();
                return (
                  <li key={product.id}>
                    <details className="rounded-2xl border border-neutral-200 p-4">
                      <summary className="min-h-12 cursor-pointer text-sm font-semibold">
                        {product.name}
                        <span className="mt-1 block text-xs font-normal text-neutral-600">
                          {productKinds[product.kind]} · {cabinetStatuses[info.status]}
                        </span>
                      </summary>
                      <div className="mt-4 space-y-4 text-sm leading-relaxed">
                        {editing === product.id ? (
                          <CabinetForm
                            key={product.id}
                            product={product}
                            today={data.today}
                            busy={busy}
                            close={() => closeEditor(product.id)}
                            save={async (storage) => {
                              if (
                                await run(
                                  { type: "cabinet", id: product.id, storage },
                                  storage.status === "IN_USE"
                                    ? "보관 정보를 반영했어요."
                                    : "보관 정보를 반영하고 아침·저녁 배치와 오늘 사용 체크를 정리했어요.",
                                )
                              )
                                closeEditor(product.id);
                            }}
                          />
                        ) : (
                          <>
                            <dl className="space-y-3">
                              <div>
                                <dt className="font-semibold">개봉일</dt>
                                <dd>{info.openedOn ?? "확인 필요"}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold">표시된 사용기한</dt>
                                <dd>{info.expiresOn ?? "확인 필요"}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold">표시된 개봉 후 사용기간</dt>
                                <dd>{openingPeriodLabel(info.periodAfterOpening)}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold">보관 메모</dt>
                                <dd className="whitespace-pre-wrap">
                                  {info.storageNote || "아직 적은 메모가 없어요."}
                                </dd>
                              </div>
                              <div>
                                <dt className="font-semibold">루틴에 기록한 사용 시작일</dt>
                                <dd>{product.startedOn ?? "기록하지 않음"} · 개봉일과 별개예요.</dd>
                              </div>
                            </dl>
                            {info.expiresOn && info.expiresOn < data.today && (
                              <p className="rounded-xl bg-surface-muted p-3">
                                입력한 표시 기한이 지났어요. 제품 표시와 기록을 다시 확인해 주세요.
                                이 안내는 제품의 안전성을 판정한 결과가 아니에요.
                              </p>
                            )}
                            {info.openedOn && info.expiresOn && info.expiresOn < info.openedOn && (
                              <p className="text-xs text-neutral-600">
                                표시 기한이 개봉일보다 앞서 기록돼 있어요. 실제 표시와 입력 내용을
                                확인해 주세요.
                              </p>
                            )}
                            <button
                              id={`cabinet-edit-${product.id}`}
                              type="button"
                              className="button-secondary w-full"
                              onClick={() => setEditing(product.id)}
                            >
                              보관 정보 기록·수정
                            </button>
                            {isProductInUse(product) ? (
                              <div className="flex flex-wrap gap-2">
                                {(["am", "pm"] as const).map((period) => (
                                  <button
                                    key={period}
                                    type="button"
                                    disabled={busy || data.plan[period].includes(product.id)}
                                    className="button-secondary flex-1"
                                    onClick={() =>
                                      void run(
                                        { type: "place", id: product.id, period },
                                        `${period === "am" ? "아침" : "저녁"} 루틴에 배치했어요.`,
                                      )
                                    }
                                  >
                                    {period === "am" ? "아침" : "저녁"}에 배치
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-neutral-600">
                                완료·중단한 제품은 배치하지 않아요. 다시 쓰기로 했다면 표시와 제품
                                상태를 확인하고 사용 상태를 직접 바꿔 주세요.
                              </p>
                            )}
                          </>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href="/routine#routine-am-heading"
                            className="button-secondary flex-1"
                          >
                            아침 루틴 보기
                          </Link>
                          <Link
                            href="/routine#routine-pm-heading"
                            className="button-secondary flex-1"
                          >
                            저녁 루틴 보기
                          </Link>
                        </div>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
