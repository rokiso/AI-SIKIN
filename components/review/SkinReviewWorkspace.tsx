"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SocialAuthModal } from "@/components/auth/SocialAuthModal";
import { SnapshotImage } from "@/components/snapshot/SnapshotTimelineView";
import { ConsultationWorkspace } from "@/components/consultation/ConsultationWorkspace";
import { sourceKey, type Excerpt } from "@/lib/consultation/types";
import {
  initialReviewRange,
  reviewRangeSchema,
  shiftReviewDate,
  type ReviewData,
} from "@/lib/review/types";
import { loadSkinReview, ReviewRequestError } from "@/lib/review/client";

export function SkinReviewWorkspace({
  isMember,
  today,
  accountId,
}: {
  isMember: boolean;
  today: string;
  accountId: string;
}) {
  const [range, setRange] = useState(initialReviewRange(today));
  const [data, setData] = useState<ReviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [selected, setSelected] = useState<Excerpt[]>([]);
  const [page, setPage] = useState(0);
  const [showNote, setShowNote] = useState(false);
  const work = useRef<AbortController | null>(null);
  const locked = useRef(false);
  const noteHeading = useRef<HTMLHeadingElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(
    async (input: { from: string; to: string }) => {
      if (locked.current) return;
      const parsed = reviewRangeSchema(today).safeParse(input);
      if (!parsed.success) {
        setError("오늘까지의 날짜 중 시작일과 종료일을 최대 90일 범위로 선택해 주세요.");
        return;
      }
      locked.current = true;
      const controller = new AbortController();
      work.current = controller;
      setLoading(true);
      setError("");
      setData(null);
      setSelected([]);
      setPage(0);
      try {
        const next = await loadSkinReview(parsed.data, controller.signal);
        if (next.accountId !== accountId)
          throw new ReviewRequestError(
            401,
            "로그인 계정이 바뀌었어요. 페이지를 새로고침해 현재 계정의 기록을 확인해 주세요.",
          );
        if (!controller.signal.aborted) {
          setData(next);
          setBlocked(false);
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : "기록을 불러오지 못했어요. 다시 시도해 주세요.",
          );
          if (reason instanceof ReviewRequestError && reason.status === 401) {
            setBlocked(true);
            setShowNote(false);
            setError(
              "로그인 상태가 바뀌어 불러온 기록과 이 화면의 미저장 노트를 비웠어요. 저장한 계정 노트는 유지돼요. 다시 로그인하거나 페이지를 새로고침해 주세요.",
            );
          }
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          locked.current = false;
        }
      }
    },
    [today, accountId],
  );
  useEffect(() => {
    // Schedule the initial request after effect setup; cleanup can cancel it
    // before it starts when the account changes or Strict Mode remounts.
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled && isMember) void load(initialReviewRange(today));
    });
    return () => {
      cancelled = true;
      work.current?.abort();
      locked.current = false;
    };
  }, [isMember, today, load]);
  if (!isMember)
    return (
      <section className="space-y-3 rounded-2xl bg-primary-50 p-4 text-sm leading-relaxed">
        <h2 className="font-semibold">내 기록은 로그인 후 확인할 수 있어요</h2>
        <p>
          계정에 저장한 사진·느낌 메모·제품 시작일만 살펴봐요. 로그인 전 루틴 체험이나 다른 사람의
          기록은 가져오지 않아요.
        </p>
        <SocialAuthModal triggerLabel="로그인하고 내 기록 돌아보기" />
      </section>
    );
  function choose(source: Excerpt) {
    setSelected((current) =>
      current.some((s) => sourceKey(s) === sourceKey(source))
        ? current.filter((s) => sourceKey(s) !== sourceKey(source))
        : current.length < 20
          ? [...current, source]
          : current,
    );
  }
  function choice(source: Excerpt) {
    const checked = selected.some((s) => sourceKey(s) === sourceKey(source));
    return (
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-neutral-200 p-3 text-sm">
        <input
          type="checkbox"
          checked={checked}
          disabled={!checked && selected.length >= 20}
          onChange={() => choose(source)}
          className="h-11 w-11 shrink-0"
        />
        <span>{source.title} 상담 노트용으로 선택</span>
      </label>
    );
  }
  const days = data ? [...data.days].reverse().slice(page * 7, (page + 1) * 7) : [];
  const hasRecords = data?.days.some((day) => day.photo || day.feeling || day.starts.length);
  function changePage(next: number) {
    setPage(next);
    requestAnimationFrame(() => resultsHeading.current?.focus());
  }
  return (
    <div data-review-workspace className="space-y-6">
      <section aria-labelledby="review-range-heading" className="space-y-3">
        <h2 id="review-range-heading" className="text-lg font-semibold">
          돌아볼 기간 선택
        </h2>
        <p className="text-sm">
          한 번에 최대 90일을 확인해요. 다른 기간은 날짜를 바꿔 살펴볼 수 있어요.
        </p>
        <div className="flex flex-wrap gap-2" aria-label="기간 빠른 선택">
          {[7, 14, 30, 90].map((count) => (
            <button
              key={count}
              type="button"
              disabled={loading}
              className="button-secondary"
              onClick={() => setRange({ from: shiftReviewDate(today, 1 - count), to: today })}
            >
              최근 {count}일
            </button>
          ))}
        </div>
        <form
          className="space-y-3"
          aria-label="돌아보기 기간"
          onSubmit={(event) => {
            event.preventDefault();
            void load(range);
          }}
        >
          <label className="block space-y-2 text-sm font-semibold">
            시작일
            <input
              type="date"
              value={range.from}
              min="1900-01-01"
              max={today}
              required
              disabled={loading}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
              className="block min-h-12 w-full min-w-0 max-w-full rounded-xl border border-neutral-300 bg-surface p-3"
            />
          </label>
          <label className="block space-y-2 text-sm font-semibold">
            종료일
            <input
              type="date"
              value={range.to}
              min="1900-01-01"
              max={today}
              required
              disabled={loading}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
              className="block min-h-12 w-full min-w-0 max-w-full rounded-xl border border-neutral-300 bg-surface p-3"
            />
          </label>
          <button type="submit" disabled={loading} className="button-primary w-full">
            {loading ? "기록 불러오는 중…" : "기간 기록 보기"}
          </button>
        </form>
      </section>
      {loading && <p role="status">선택한 기간의 내 기록을 불러오고 있어요.</p>}
      {error && (
        <div role="alert" className="space-y-3 rounded-xl border border-neutral-200 p-4 text-sm">
          <p>{error}</p>
          <p>날짜 선택은 유지해요. 기간 기록 보기를 다시 눌러 확인해 주세요.</p>
          {blocked && (
            <>
              <SocialAuthModal triggerLabel="다시 로그인하기" />
              <button
                type="button"
                className="button-secondary w-full"
                onClick={() => window.location.reload()}
              >
                페이지 새로고침
              </button>
            </>
          )}
        </div>
      )}
      {data && (
        <>
          <section aria-labelledby="review-results-heading" className="space-y-4">
            <h2
              ref={resultsHeading}
              id="review-results-heading"
              tabIndex={-1}
              className="scroll-mt-24 text-lg font-semibold"
            >
              {data.from} ~ {data.to} 기록
            </h2>
            {!hasRecords && (
              <p role="status" className="rounded-xl bg-surface-muted p-4 text-sm">
                선택한 기간에는 기록 없음. 다른 기간을 선택하거나 기존 루틴·피부 기록 화면에서 직접
                기록할 수 있어요.
              </p>
            )}
            <p className="text-sm leading-relaxed">
              사용 시작일은 현재 등록한 날짜이며 날짜별 실제 사용이나 과거 배치 이력이 아니에요.
              삭제한 제품이나 수정 전 시작일은 복원하지 않아요. 시작일을 등록하지 않은 현재 제품:{" "}
              {data.undatedProductCount}개 · 시작일 기록 없음.
            </p>
            <p className="text-sm leading-relaxed">
              사진 링크는 약 5분 동안 유효해요. 사진이 보이지 않으면 기간 기록 보기를 다시 눌러
              주세요. 노트에는 사진이 아닌 기록 날짜만 포함할 수 있어요.
            </p>
            <p role="status" className="text-sm">
              최근 날짜부터 {page * 7 + 1}~{Math.min((page + 1) * 7, data.days.length)}일 표시 ·
              상담용 선택 {selected.length}/20개
            </p>
            <ol aria-label="날짜별 내 피부 기록" className="space-y-4">
              {days.map((day) => (
                <li key={day.date}>
                  <article
                    aria-label={`${day.date} 기록`}
                    className="space-y-4 rounded-2xl border border-neutral-200 p-4 text-sm leading-relaxed"
                  >
                    <h3 className="font-semibold">{day.date}</h3>
                    <section aria-label="사진 기록" className="space-y-3">
                      <h4 className="font-semibold">피부 사진 기록</h4>
                      {day.photo ? (
                        <>
                          {day.photo.thumbnailUrl ? (
                            <SnapshotImage
                              retryHint="사진을 불러오지 못했어요. 위의 기간 기록 보기를 다시 눌러 확인해 주세요."
                              key={`${day.date}:${data.urlExpiresAt}`}
                              snapshot={{
                                recordDate: day.date,
                                thumbnailUrl: day.photo.thumbnailUrl,
                              }}
                            />
                          ) : day.photo.deletionRequested ? (
                            <p>
                              사진 삭제를 요청해 표시하지 않아요. 기록 날짜와 별도로 남긴 메모는
                              유지돼요.
                            </p>
                          ) : (
                            <p>
                              사진을 불러오지 못했어요. 기록 날짜는 유지돼요. 기간 기록 보기로 다시
                              확인해 주세요.
                            </p>
                          )}
                          {choice(day.photo.excerpt)}
                        </>
                      ) : (
                        <p>기록 없음</p>
                      )}
                    </section>
                    <section aria-label="날짜별 느낌 메모" className="space-y-3">
                      <h4 className="font-semibold">느낌 메모</h4>
                      {day.feeling ? (
                        <>
                          <p className="whitespace-pre-wrap">{day.feeling.text}</p>
                          {choice(day.feeling)}
                        </>
                      ) : (
                        <p>기록 없음</p>
                      )}
                    </section>
                    <section aria-label="등록한 사용 시작일" className="space-y-3">
                      <h4 className="font-semibold">등록한 제품 사용 시작일</h4>
                      {day.starts.length ? (
                        day.starts.map((source) => (
                          <div key={sourceKey(source)} className="space-y-2">
                            <p>{source.title}</p>
                            {choice(source)}
                          </div>
                        ))
                      ) : (
                        <p>기록 없음</p>
                      )}
                    </section>
                    <p className="text-neutral-600">과거 루틴 배치: 기록 없음</p>
                  </article>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={page === 0}
                className="button-secondary"
                onClick={() => changePage(page - 1)}
              >
                더 최근 날짜
              </button>
              <button
                type="button"
                disabled={(page + 1) * 7 >= data.days.length}
                className="button-secondary"
                onClick={() => changePage(page + 1)}
              >
                이전 날짜
              </button>
            </div>
          </section>
          <button
            type="button"
            disabled={!selected.length}
            className="button-primary w-full"
            onClick={() => {
              setShowNote(true);
              requestAnimationFrame(() => noteHeading.current?.focus());
            }}
          >
            선택한 기록을 상담 노트에서 확인
          </button>
        </>
      )}
      {showNote && !blocked && (
        <section id="consultation-page" className="space-y-4 border-t border-neutral-200 pt-5">
          <h2 ref={noteHeading} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold">
            기존 피부 상담 준비 노트
          </h2>
          <ConsultationWorkspace isMember offeredSources={selected} />
        </section>
      )}
      <nav aria-label="돌아보기 다음 단계" className="grid gap-3">
        <Link href="/routine" className="button-secondary w-full">
          내 스킨케어 루틴
        </Link>
        <Link href="/snapshot" className="button-secondary w-full">
          피부 기록 화면
        </Link>
        <Link href="/mypage" className="button-secondary w-full">
          마이페이지
        </Link>
      </nav>
    </div>
  );
}
