"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { SocialAuthModal } from "@/components/auth/SocialAuthModal";
import { getKstDate } from "@/lib/dashboard/date";
import { productRoles } from "@/lib/guide/skincare";
import { concernConsultation } from "@/lib/guide/concerns";
import {
  emptyRoutine,
  readTrial,
  routineRequest,
  RoutineRequestError,
  trialKey,
} from "@/lib/routine/client";
import {
  applyRoutineCommand,
  emptyDay,
  productKinds,
  repeatedRoles,
  type OwnedProduct,
  type RoutineCommand,
  type RoutineData,
  type RoutinePlan,
} from "@/lib/routine/types";
import { ProductForm } from "./ProductForm";
import { CabinetView } from "./CabinetView";
import { cabinetStatuses, isProductInUse } from "@/lib/routine/cabinet";

export function RoutineWorkspace({
  isMember,
  view = "routine",
}: {
  isMember: boolean;
  view?: "routine" | "cabinet";
}) {
  const [data, setData] = useState<RoutineData | null>(null);
  const [trialPlan, setTrialPlan] = useState<RoutinePlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [storageWarning, setStorageWarning] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [editor, setEditor] = useState<OwnedProduct | "new" | null>(null);
  const [memo, setMemo] = useState("");
  const memoDirty = useRef(false);
  const lock = useRef(false);
  const work = useRef<AbortController | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const revealedHash = useRef("");
  useEffect(() => {
    if (!data) return;
    function revealSection() {
      const hash = window.location.hash.slice(1);
      if (
        !["routine-products-heading", "routine-am-heading", "routine-pm-heading"].includes(hash) ||
        revealedHash.current === hash
      )
        return;
      const target = document.getElementById(hash);
      if (target) {
        revealedHash.current = hash;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start" });
      }
    }
    revealSection();
    window.addEventListener("hashchange", revealSection);
    return () => window.removeEventListener("hashchange", revealSection);
  }, [data, view]);
  useEffect(() => () => work.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    work.current = controller;
    async function load() {
      setLoading(true);
      setError("");
      setBlocked(false);
      let trial: RoutineData | null = null;
      try {
        trial = readTrial();
      } catch {
        setStorageWarning(
          "이 탭의 임시 내용을 읽지 못했어요. 체험은 화면에서 계속할 수 있지만 새로고침하면 사라질 수 있어요.",
        );
      }
      try {
        const next = isMember
          ? await routineRequest(controller.signal)
          : (trial ?? emptyRoutine(getKstDate()));
        if (controller.signal.aborted) return;
        setData(next);
        setTrialPlan(trial?.plan ?? null);
        if (!memoDirty.current) setMemo(next.day.note);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setBlocked(true);
          setError(reason instanceof Error ? reason.message : "루틴을 불러오지 못했어요.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [isMember, refresh, view]);
  useEffect(() => {
    function checkDay() {
      if (
        !lock.current &&
        data &&
        data.today !== getKstDate() &&
        document.visibilityState === "visible"
      )
        setRefresh((value) => value + 1);
    }
    const timer = window.setInterval(checkDay, 60000);
    window.addEventListener("focus", checkDay);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", checkDay);
    };
  }, [data]);

  function persistTrial(next: RoutineData) {
    try {
      sessionStorage.setItem(trialKey, JSON.stringify(next));
      setStorageWarning("");
    } catch {
      setStorageWarning(
        "브라우저 임시 보관을 하지 못했어요. 현재 화면에서만 체험 중이며 새로고침하거나 떠나면 내용이 사라질 수 있어요.",
      );
    }
  }
  async function run(command: RoutineCommand, success: string, focusId?: string) {
    if (!data || lock.current || loading || blocked) return false;
    setError("");
    lock.current = true;
    setPending(true);
    setMessage("");
    const controller = new AbortController();
    work.current = controller;
    try {
      let next: RoutineData;
      if (isMember)
        next = await routineRequest(controller.signal, { revision: data.revision, command });
      else {
        const today = getKstDate();
        const changed = applyRoutineCommand(
          data.plan,
          data.today === today ? data.day : emptyDay(),
          command,
          today,
          () => crypto.randomUUID(),
        );
        next = { ...data, ...changed, today, revision: data.revision + 1 };
        if (command.type === "note")
          next.recentNotes = [
            { date: today, note: next.day.note },
            ...data.recentNotes.filter((item) => item.date !== today),
          ]
            .filter((item) => item.note)
            .slice(0, 7);
        persistTrial(next);
      }
      if (controller.signal.aborted) return false;
      setData(next);
      if (command.type === "note") {
        memoDirty.current = false;
        setMemo(next.day.note);
      }
      setMessage(`${isMember ? "계정 저장 완료" : "체험에 반영"} · ${success}`);
      if (focusId) requestAnimationFrame(() => document.getElementById(focusId)?.focus());
      return true;
    } catch (reason) {
      setBlocked(
        reason instanceof RoutineRequestError &&
          ![
            "INVALID_START_DATE",
            "INVALID_ROUTINE_INPUT",
            "ROUTINE_LIMIT",
            "ROUTINE_NOT_EMPTY",
            "INVALID_CABINET_DATA",
            "INACTIVE_PRODUCT",
          ].includes(reason.code),
      );
      if (!controller.signal.aborted)
        setError(
          reason instanceof Error
            ? reason.message
            : "루틴 변경을 확인하지 못했어요. 다시 불러와 주세요.",
        );
      return false;
    } finally {
      lock.current = false;
      if (!controller.signal.aborted) setPending(false);
    }
  }
  function closeEditor() {
    setEditor(null);
    requestAnimationFrame(() => addButton.current?.focus());
  }
  function clearTrial() {
    if (
      !window.confirm(
        "이 탭의 체험 제품·보관 정보·배치·체크·메모를 함께 비울까요? 계정 기록은 바뀌지 않아요.",
      )
    )
      return;
    try {
      sessionStorage.removeItem(trialKey);
      setStorageWarning("");
    } catch {
      setStorageWarning(
        "브라우저 임시 내용을 지우지 못했어요. 공유 기기라면 체험을 마친 뒤 이 탭을 닫아 주세요.",
      );
    }
    setTrialPlan(null);
    if (!isMember) {
      setData(emptyRoutine(getKstDate()));
      setMemo("");
      memoDirty.current = false;
      setEditor(null);
      setError("");
      setBlocked(false);
    }
    setMessage("현재 화면의 체험 내용을 비웠어요. 계정 기록은 바뀌지 않았어요.");
  }
  const disabled = loading || pending || blocked;
  return (
    <div className="space-y-6">
      <section
        aria-labelledby="routine-mode-heading"
        className="space-y-3 rounded-2xl border border-primary-200 bg-primary-50 p-4 text-sm leading-relaxed text-neutral-700"
      >
        <h2 id="routine-mode-heading" className="font-semibold text-primary-800">
          {isMember
            ? view === "cabinet"
              ? "로그인 계정에 저장하는 보관함"
              : "로그인 계정에 저장하는 루틴"
            : "로그인 전 · 현재 탭에서 체험"}
        </h2>
        <p>
          {isMember
            ? "변경에 성공하면 현재 로그인한 계정에 저장돼요. 체험 내용은 자동으로 계정에 옮기지 않아요."
            : "서버나 계정에는 저장하지 않아요. 현재 탭의 브라우저 임시 보관을 사용하므로 탭을 닫으면 사라질 수 있어요. 공유 기기라면 체험 후 내용을 비워 주세요."}
        </p>
        {!isMember && (
          <>
            <p>
              로그인 후 계정에 제품이 없을 때만 제품·보관 정보·배치를 직접 복사할 수 있어요. 체험
              사용 체크와 느낌 메모는 이전하지 않아요.
            </p>
            <SocialAuthModal
              triggerLabel={
                view === "cabinet" ? "로그인하고 보관함 저장하기" : "로그인하고 루틴 저장하기"
              }
            />
          </>
        )}
        {trialPlan?.products.length || (!isMember && data?.plan.products.length) ? (
          <button
            type="button"
            onClick={clearTrial}
            disabled={pending || loading}
            className="button-secondary w-full"
          >
            이 탭의 체험 내용 비우기
          </button>
        ) : null}
      </section>
      {storageWarning && (
        <p role="alert" className="rounded-xl bg-surface-muted p-4 text-sm leading-relaxed">
          {storageWarning}
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm">
          {isMember ? "계정 루틴을 불러오고 있어요…" : "이 탭의 체험을 준비하고 있어요…"}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-neutral-200 bg-surface-muted p-4 text-sm leading-relaxed"
        >
          <p>{error}</p>
          <p>
            작성 중인 제품 입력과 느낌 메모는 유지해요. 저장 여부를 확인한 뒤 다시 진행해 주세요.
          </p>
          <button
            type="button"
            onClick={() => setRefresh((value) => value + 1)}
            disabled={loading || pending}
            className="button-secondary w-full"
          >
            {view === "cabinet" ? "보관함 다시 불러오기" : "루틴 다시 불러오기"}
          </button>
          {isMember && (
            <Link href="/mypage" className="button-secondary w-full">
              마이페이지에서 로그인 확인
            </Link>
          )}
        </div>
      )}
      <p role="status" aria-atomic="true" className="text-sm leading-relaxed text-primary-800">
        {pending ? "변경을 처리하고 있어요…" : message}
      </p>
      {data && (
        <fieldset
          disabled={disabled}
          aria-label={view === "cabinet" ? "내 보관함 편집" : "내 루틴 편집"}
          className="min-w-0 space-y-6"
        >
          {isMember && trialPlan?.products.length && !data.plan.products.length ? (
            <section className="space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm leading-relaxed">
              <h2 className="font-semibold">이 탭에서 체험한 제품이 있어요</h2>
              <p>
                체험 제품 {trialPlan.products.length}개와 보관 정보·아침·저녁 배치를 복사해요.
                체크와 느낌 메모는 옮기지 않으며 기존 계정 루틴을 덮어쓰지 않아요.
              </p>
              <ul className="list-inside list-disc">
                {trialPlan.products.map((item) => (
                  <li key={item.id}>{item.name}</li>
                ))}
              </ul>
              <button
                type="button"
                className="button-secondary w-full"
                onClick={() =>
                  void run({ type: "import", plan: trialPlan }, "체험 제품과 배치를 복사했어요.")
                }
              >
                체험 제품·배치를 계정에 저장
              </button>
            </section>
          ) : null}
          {view === "cabinet" ? (
            <CabinetView data={data} busy={disabled} run={run} />
          ) : (
            <>
              <Link href="/routine/cabinet" className="button-secondary w-full">
                내 화장품 보관함 · 개봉·기한·사용 상태
              </Link>
              <section aria-labelledby="routine-products-heading" className="space-y-3">
                <h2 id="routine-products-heading" tabIndex={-1} className="text-lg font-semibold">
                  가지고 있는 제품{" "}
                  <span className="text-sm font-normal text-neutral-600">
                    {data.plan.products.length}/20
                  </span>
                </h2>
                <p className="text-sm leading-relaxed text-neutral-600">
                  제품을 등록한 뒤 필요한 시간대에만 배치해요. 이름을 누르면 수정하거나 루틴에서 뺄
                  수 있어요.
                </p>
                <button
                  ref={addButton}
                  type="button"
                  disabled={disabled || data.plan.products.length >= 20}
                  onClick={() => setEditor("new")}
                  className="button-primary w-full"
                >
                  제품 등록하기
                </button>
                {editor && (
                  <ProductForm
                    key={editor === "new" ? "new" : editor.id}
                    product={editor === "new" ? null : editor}
                    today={data.today}
                    busy={disabled}
                    close={closeEditor}
                    save={async (product) => {
                      if (
                        await run(
                          editor === "new"
                            ? { type: "add", product }
                            : { type: "edit", id: editor.id, product },
                          "제품 정보를 반영했어요.",
                        )
                      )
                        closeEditor();
                    }}
                  />
                )}
                {!data.plan.products.length && (
                  <p className="rounded-xl bg-surface-muted p-4 text-sm leading-relaxed">
                    아직 등록한 제품이 없어요. 새로 사지 않아도 돼요. 지금 쓰는 제품 하나부터
                    적어보세요.
                  </p>
                )}
                <ul aria-label="내 제품 목록" className="space-y-3">
                  {data.plan.products.map((product) => (
                    <li key={product.id}>
                      <details className="rounded-2xl border border-neutral-200 p-4">
                        <summary className="min-h-11 cursor-pointer text-sm font-semibold">
                          {product.name}
                          <span className="mt-1 block text-xs font-normal text-neutral-600">
                            {productKinds[product.kind]}
                          </span>
                        </summary>
                        <div className="mt-3 space-y-3 text-sm leading-relaxed">
                          <p>사용 시작일: {product.startedOn ?? "기록하지 않음"}</p>
                          {!isProductInUse(product) && (
                            <p className="rounded-xl bg-surface-muted p-3">
                              {cabinetStatuses[product.storage!.status]} · 배치에서 정리한
                              제품이에요. 보관함에 제품 정보가 남아 있어요.
                            </p>
                          )}
                          {product.note && <p className="whitespace-pre-wrap">{product.note}</p>}
                          <div className="flex flex-wrap gap-2">
                            {(["am", "pm"] as const).map((period) => (
                              <button
                                key={period}
                                type="button"
                                className="button-secondary flex-1"
                                disabled={
                                  disabled ||
                                  !isProductInUse(product) ||
                                  data.plan[period].includes(product.id)
                                }
                                onClick={() =>
                                  void run(
                                    { type: "place", id: product.id, period },
                                    `${product.name} ${period === "am" ? "아침" : "저녁"} 배치`,
                                  )
                                }
                              >
                                {period === "am" ? "아침" : "저녁"}에 배치
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditor(product)}
                            className="button-secondary w-full"
                          >
                            제품 정보 수정
                          </button>
                          <button
                            type="button"
                            className="button-secondary w-full"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `${product.name} 제품·보관 정보와 아침·저녁 배치를 삭제할까요? 느낌 메모는 남겨둬요.`,
                                )
                              )
                                void run(
                                  { type: "delete", id: product.id },
                                  "제품과 배치를 삭제했어요.",
                                );
                            }}
                          >
                            제품 삭제
                          </button>
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>
              <section
                aria-labelledby="routine-basics-heading"
                className="space-y-2 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed"
              >
                <h2 id="routine-basics-heading" className="font-semibold">
                  적은 단계로도 괜찮아요
                </h2>
                <p>
                  {productRoles[1].note} {productRoles[2].use}
                </p>
                <p>
                  일반적으로 세안 뒤 선택 제품·보습을 살펴보고, 낮에는 자외선 차단을 더해요. 실제
                  제품 사용법을 우선하고, 같은 역할을 모두 겹칠 필요는 없어요.
                </p>
                <Link href="/catalog/products/guide" className="button-secondary w-full">
                  제품 역할·사용 순서 알아보기
                </Link>
              </section>
              <p className="text-sm font-medium">오늘 {data.today} · 한국 시간 기준</p>
              {(["am", "pm"] as const).map((period) => {
                const label = period === "am" ? "아침" : "저녁",
                  duplicates = repeatedRoles(data.plan, period),
                  used = period === "am" ? data.day.amUsed : data.day.pmUsed;
                return (
                  <section
                    key={period}
                    aria-labelledby={`routine-${period}-heading`}
                    className="space-y-3"
                  >
                    <h2
                      id={`routine-${period}-heading`}
                      tabIndex={-1}
                      className="text-lg font-semibold"
                    >
                      {label} 루틴
                    </h2>
                    {duplicates.length > 0 && (
                      <p className="rounded-xl bg-primary-50 p-4 text-sm leading-relaxed">
                        비슷한 역할이 여러 개예요: {duplicates.join(", ")}. 모두 쓸 필요는 없어요.
                        사용 목적과 사용법을 살펴보고 필요한 것만 남겨도 괜찮아요. 이 안내는 위험
                        여부를 판정한 것이 아니에요.
                      </p>
                    )}
                    {!data.plan[period].length && (
                      <p className="rounded-xl bg-surface-muted p-4 text-sm">
                        아직 {label}에 배치한 제품이 없어요. 내 제품 목록에서 골라보세요.
                      </p>
                    )}
                    <ol aria-label={`${label} 제품 사용 순서`} className="space-y-3">
                      {data.plan[period].map((id, index) => {
                        const product = data.plan.products.find((item) => item.id === id)!;
                        return (
                          <li
                            key={id}
                            id={`${period}-${id}`}
                            tabIndex={-1}
                            className="scroll-mt-24 space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm"
                          >
                            <h3 className="font-semibold">
                              {index + 1}. {product.name}
                            </h3>
                            <p className="text-xs text-neutral-600">{productKinds[product.kind]}</p>
                            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-neutral-200 p-3">
                              <input
                                type="checkbox"
                                className="h-5 w-5 accent-primary-700"
                                checked={used.includes(id)}
                                onChange={(event) =>
                                  void run(
                                    {
                                      type: "check",
                                      id,
                                      period,
                                      checked: event.target.checked,
                                      date: data.today,
                                    },
                                    `${product.name} 오늘 ${label} 사용 체크 변경`,
                                  )
                                }
                              />
                              오늘 {label} 사용했어요
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={disabled || index === 0}
                                aria-label={`${product.name} ${label} 순서 위로`}
                                className="button-secondary flex-1"
                                onClick={() =>
                                  void run(
                                    { type: "move", id, period, direction: "up" },
                                    `${product.name} 순서를 위로 옮겼어요.`,
                                    `${period}-${id}`,
                                  )
                                }
                              >
                                <ArrowUp aria-hidden="true" size={18} strokeWidth={1.75} />
                                위로
                              </button>
                              <button
                                type="button"
                                disabled={disabled || index === data.plan[period].length - 1}
                                aria-label={`${product.name} ${label} 순서 아래로`}
                                className="button-secondary flex-1"
                                onClick={() =>
                                  void run(
                                    { type: "move", id, period, direction: "down" },
                                    `${product.name} 순서를 아래로 옮겼어요.`,
                                    `${period}-${id}`,
                                  )
                                }
                              >
                                <ArrowDown aria-hidden="true" size={18} strokeWidth={1.75} />
                                아래로
                              </button>
                            </div>
                            <button
                              type="button"
                              className="button-secondary w-full"
                              onClick={() =>
                                void run(
                                  { type: "unplace", id, period },
                                  `${label} 배치만 뺐어요. 내 제품 목록에는 남아 있어요.`,
                                )
                              }
                            >
                              {label} 루틴에서만 빼기
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                );
              })}
              <section aria-labelledby="routine-feeling-heading" className="space-y-3">
                <h2 id="routine-feeling-heading" className="text-lg font-semibold">
                  오늘 사용 후 느낀 점
                </h2>
                <p id="routine-causality" className="text-sm leading-relaxed text-neutral-600">
                  당김·번들거림·따가움과 사용 시점, 달라진 환경 등을 적어보세요. 함께 사용한
                  제품·세안·환경 등 여러 요인이 있을 수 있어요. 특정 제품이 원인이라고 자동 판단하지
                  않아요.
                </p>
                <label htmlFor="routine-feeling" className="block text-sm font-medium">
                  느낌 메모 (선택 · 500자)
                </label>
                <textarea
                  id="routine-feeling"
                  aria-describedby="routine-causality"
                  rows={4}
                  maxLength={500}
                  value={memo}
                  onChange={(event) => {
                    memoDirty.current = true;
                    setMemo(event.target.value);
                  }}
                  className="min-h-24 w-full rounded-xl border border-neutral-300 bg-surface p-3 text-sm"
                />
                <p className="text-xs text-neutral-600">
                  {memo.length}/500 · 작성만으로 저장되지 않아요. 빈 내용으로 저장하면 오늘 메모를
                  지워요.
                </p>
                <button
                  type="button"
                  disabled={disabled || memo === data.day.note}
                  onClick={() =>
                    void run(
                      { type: "note", text: memo.trim(), date: data.today },
                      "오늘 느낌 메모를 반영했어요.",
                    )
                  }
                  className="button-primary w-full"
                >
                  {isMember ? "느낌 메모 계정에 저장" : "느낌 메모 체험에 반영"}
                </button>
                <p className="rounded-xl bg-surface-muted p-4 text-sm leading-relaxed">
                  {concernConsultation}
                </p>
                <h3 className="font-semibold">최근 느낌 메모 · 최대 7건</h3>
                {!data.recentNotes.length ? (
                  <p className="text-sm text-neutral-600">아직 저장한 느낌 메모가 없어요.</p>
                ) : (
                  <ul className="space-y-3">
                    {data.recentNotes.map((item) => (
                      <li
                        key={item.date}
                        className="rounded-xl border border-neutral-200 p-4 text-sm"
                      >
                        <time dateTime={item.date} className="font-medium">
                          {item.date}
                        </time>
                        <p className="mt-2 whitespace-pre-wrap leading-relaxed">{item.note}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </fieldset>
      )}
      <section
        aria-labelledby="routine-record-heading"
        className="space-y-3 border-t border-neutral-200 pt-5 text-sm leading-relaxed"
      >
        <h2 id="routine-record-heading" className="font-semibold">
          사진과 피부 변화는 기존 기록에서
        </h2>
        <p>
          {isMember
            ? data?.snapshotRecorded
              ? "오늘 피부 스냅샷이 이미 있어요. 같은 사진을 다시 등록할 필요는 없어요."
              : "루틴 체크와 사진 기록은 서로 달라요. 사진·캘린더는 기존 피부 기록에서 이어가요."
            : "사진·캘린더 기록은 로그인 후 기존 피부 기록 화면에서 이용해요. 체험 루틴은 피부 기록으로 자동 저장되지 않아요."}
        </p>
        <Link href="/snapshot" className="button-secondary w-full">
          피부 기록·캘린더로 이동
        </Link>
      </section>
    </div>
  );
}
