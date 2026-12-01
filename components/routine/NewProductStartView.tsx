"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { productKinds, type RoutineData, type RoutineCommand } from "@/lib/routine/types";
import { cabinetStatuses, isProductInUse, openingPeriodLabel } from "@/lib/routine/cabinet";
import { sameKindInRoutine } from "@/lib/routine/start";
import { concernConsultation } from "@/lib/guide/concerns";
import { ProductForm } from "./ProductForm";

export function NewProductStartView({
  data,
  busy,
  run,
}: {
  data: RoutineData;
  busy: boolean;
  run: (command: RoutineCommand, message: string, focusId?: string) => Promise<boolean>;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const selected = data.plan.products.find((product) => product.id === selectedId);
  function close() {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }
  return (
    <div className="space-y-6 break-words">
      <section aria-labelledby="start-select-heading" className="space-y-3">
        <h2 id="start-select-heading" className="text-lg font-semibold">
          살펴볼 보유 제품 하나 고르기
        </h2>
        <p className="text-sm leading-relaxed">
          루틴·보관함에 등록한 같은 제품을 사용해요. 고르는 것만으로 루틴에 배치하거나 사용 시작일을
          기록하지 않아요.
        </p>
        {!data.plan.products.length ? (
          <div className="space-y-3 rounded-2xl border border-neutral-200 p-4">
            <h3 className="font-semibold">아직 등록한 보유 제품이 없어요</h3>
            <p className="text-sm leading-relaxed">
              새로 살 필요는 없어요. 이미 가진 제품을 루틴에서 한 번 등록하면 여기서도 선택할 수
              있어요.
            </p>
            <Link href="/routine#routine-products-heading" className="button-primary w-full">
              루틴에서 보유 제품 등록하기
            </Link>
          </div>
        ) : (
          <>
            <label htmlFor="start-product" className="block text-sm font-semibold">
              새로 살펴볼 제품
            </label>
            <select
              id="start-product"
              value={selectedId}
              disabled={busy || (editing && Boolean(selected))}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setEditing(false);
              }}
              className="min-h-12 w-full min-w-0 rounded-xl border border-neutral-300 bg-surface p-3 text-sm"
            >
              <option value="">제품을 직접 선택해 주세요</option>
              {data.plan.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · {productKinds[product.kind]}
                </option>
              ))}
            </select>
            {editing && selected && (
              <p className="text-xs text-neutral-600">
                수정을 저장하거나 취소하면 다른 제품을 선택할 수 있어요.
              </p>
            )}
            {!selected && (
              <p
                role={selectedId ? "alert" : "status"}
                className="rounded-xl bg-surface-muted p-3 text-sm leading-relaxed"
              >
                {selectedId
                  ? "선택했던 제품을 현재 목록에서 찾지 못했어요. 제품을 다시 선택해 주세요."
                  : "아직 선택한 제품이 없어요. 제품을 고르면 기존 정보와 같은 종류의 루틴 제품을 살펴볼 수 있어요."}
              </p>
            )}
          </>
        )}
      </section>
      {selected && (
        <section
          aria-labelledby="start-selected-heading"
          className="space-y-4 rounded-2xl border border-neutral-200 p-4"
        >
          <h2 id="start-selected-heading" className="text-lg font-semibold">
            {selected.name}
          </h2>
          <p className="text-sm">
            {productKinds[selected.kind]} · {cabinetStatuses[selected.storage?.status ?? "IN_USE"]}
          </p>
          <dl className="space-y-3 text-sm leading-relaxed">
            <div>
              <dt className="font-semibold">기존 사용 시작일</dt>
              <dd>{selected.startedOn ?? "기록하지 않음"} · 개봉일과 별개예요.</dd>
            </div>
            <div>
              <dt className="font-semibold">보관함에 기록한 개봉일</dt>
              <dd>{selected.storage?.openedOn ?? "확인 필요"}</dd>
            </div>
            <div>
              <dt className="font-semibold">보관함에 기록한 표시 사용기한</dt>
              <dd>{selected.storage?.expiresOn ?? "확인 필요"}</dd>
            </div>
            <div>
              <dt className="font-semibold">표시된 개봉 후 사용기간</dt>
              <dd>{openingPeriodLabel(selected.storage?.periodAfterOpening ?? null)}</dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-neutral-600">
            기록된 날짜만으로 사용해도 안전하다고 판단하지 않아요. 실제 제품 표시·보관 방법과 제품
            상태를 함께 확인해 주세요.
          </p>
          <div className="space-y-3 border-t border-neutral-200 pt-4">
            <h3 className="font-semibold">현재 루틴에 같은 종류로 등록한 다른 제품</h3>
            <p className="text-xs leading-relaxed text-neutral-600">
              등록한 제품 종류만 비교해요. 종류가 달라도 역할은 겹칠 수 있고, 같은 종류라고 성분
              조합이나 함께 사용할 때의 안전성을 알 수는 없어요. 실제 역할과 사용법은 제품 표시를
              확인해 주세요.
            </p>
            {selected.kind === "OTHER" ? (
              <p className="text-sm">
                ‘기타’는 역할을 분류하지 않았어요. 제품 표시와 기존 루틴을 직접 살펴봐 주세요.
              </p>
            ) : (
              <ul className="space-y-2 text-sm" aria-label="같은 종류의 기존 루틴 제품">
                {sameKindInRoutine(data.plan, selected.id).map(({ period, products }) => (
                  <li key={period} className="rounded-xl bg-surface-muted p-3">
                    <span className="font-semibold">{period === "am" ? "아침" : "저녁"} 루틴</span>
                    <p className="mt-1">
                      {products.length
                        ? products.map((product) => product.name).join(" · ")
                        : "같은 종류로 등록한 다른 제품이 없어요. 이 결과가 역할 중복 없음이나 안전함을 의미하지는 않아요."}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!isProductInUse(selected) ? (
            <div className="space-y-3 rounded-xl bg-surface-muted p-3 text-sm leading-relaxed">
              <p>
                완료·중단한 제품이에요. 이 페이지에서 사용 상태를 바꾸거나 다시 배치하지 않아요.
                다시 쓰기로 했다면 제품 표시·상태를 확인하고 보관함에서 직접 정리해 주세요.
              </p>
              <Link href="/routine/cabinet" className="button-secondary w-full">
                보관함에서 상태 살펴보기
              </Link>
            </div>
          ) : editing ? (
            <ProductForm
              key={selected.id}
              product={selected}
              today={data.today}
              busy={busy}
              close={close}
              save={async (product) => {
                if (
                  await run(
                    { type: "edit", id: selected.id, product },
                    "기존 제품의 사용 시작일과 정보를 반영했어요.",
                  )
                )
                  close();
              }}
            />
          ) : (
            <>
              <p className="text-sm leading-relaxed">
                실제로 사용한 뒤 시작일을 기록해 주세요. 계획한 날짜를 자동으로 넣거나 개봉일로
                옮기지 않아요. 수정 내용은 기존 루틴·보관함의 같은 제품에 반영돼요.
              </p>
              <button
                ref={editButton}
                type="button"
                disabled={busy}
                onClick={() => setEditing(true)}
                className="button-secondary w-full"
              >
                사용 시작일·제품 정보 수정
              </button>
            </>
          )}
        </section>
      )}
      <section aria-labelledby="start-checks-heading" className="space-y-4">
        <h2 id="start-checks-heading" className="text-lg font-semibold">
          사용 전 차근차근 살펴봐요
        </h2>
        <ol className="space-y-4 text-sm leading-relaxed">
          <li className="space-y-2 rounded-2xl bg-surface-muted p-4">
            <h3 className="font-semibold">1. 제품 표시와 실제 상태 확인</h3>
            <p>
              사용 목적, 바르는 부위, 씻어내는 제품인지, 표시된 사용량·횟수·주의사항을 읽어봐요.
              사용기한·개봉 후 사용기간·보관 지침과 색·냄새·제형 변화도 함께 살펴봐요.
            </p>
            <p>
              모르는 내용은 임의로 채우지 말고 제조·판매처에 확인해요. 같은 이름의 성분이 있어도
              제품 전체의 사용법이나 안전성을 단정할 수 없어요.
            </p>
          </li>
          <li className="space-y-2 rounded-2xl bg-surface-muted p-4">
            <h3 className="font-semibold">2. 기존 관리를 유지하며 하나씩 관찰</h3>
            <p>
              여러 제품과 생활 습관을 한꺼번에 바꾸면 어떤 상황에서 불편했는지 구분하기 어려워요. 잘
              맞던 기본 관리를 유지하며 새 제품을 여러 개 동시에 추가하기보다 하나씩 살펴봐요.
            </p>
            <p>
              토너·앰플은 선택 단계예요. 비슷한 목적의 제품을 모두 겹칠 필요는 없어요. 제품별 근거
              없이 공통 사용량·횟수·적응 기간이나 함께 쓰는 성분의 안전성을 정하지 않아요. 실제 제품
              표시와 필요한 경우 전문가의 안내를 우선해요.
            </p>
          </li>
          <li className="space-y-2 rounded-2xl bg-surface-muted p-4">
            <h3 className="font-semibold">3. 느낀 점은 기존 메모에</h3>
            <p>
              사용 시점, 당김·번들거림·따가움 등 관찰한 느낌과 세안·환경 변화 등을 아래 메모에
              적어봐요. 메모는 제품별 새 일지가 아니라 루틴과 공유하는 오늘의 공통 기록이에요. 제품
              이름이나 원인을 자동으로 넣지 않아요.
            </p>
          </li>
        </ol>
      </section>
      <aside
        aria-labelledby="start-safety-heading"
        className="space-y-2 rounded-2xl border border-neutral-200 p-4 text-sm leading-relaxed"
      >
        <h2 id="start-safety-heading" className="font-semibold">
          미리 확인해도 자극이 없다고 보장할 수는 없어요
        </h2>
        <p>
          소량 사용이나 사전 확인만으로 알레르기·자극이 없다고 보장할 수 없어요. 불편함을 참고 계속
          쓰거나 새 제품을 추가하며 기다릴 필요는 없어요.
        </p>
        <p>{concernConsultation}</p>
      </aside>
      <nav aria-label="새 화장품 시작하기 다음 단계" className="grid gap-3">
        <Link href="/routine" className="button-secondary w-full">
          기존 아침·저녁 루틴 살펴보기
        </Link>
        <Link href="/routine/cabinet" className="button-secondary w-full">
          제품 표시·보관 정보 살펴보기
        </Link>
      </nav>
    </div>
  );
}
