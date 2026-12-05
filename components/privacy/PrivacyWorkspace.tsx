"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { SocialAuthModal } from "@/components/auth/SocialAuthModal";
import {
  consentStatusSchema,
  consentTermsSchema,
  type ConsentStatus,
  type ConsentTerms,
} from "@/lib/consent/types";
import {
  photoKinds,
  kindSchema,
  inventorySchema,
  previewSchema,
  type Inventory,
  type PhotoTarget,
  type PhotoScope,
  type PhotoPreview,
} from "@/lib/privacy/types";
import { privacyRequest, PrivacyRequestError } from "@/lib/privacy/client";
import { notifyPrivacyTabs } from "@/lib/privacy/tab-events";

const scopes = {
  PHOTO_ONLY: "사진 원본만 삭제",
  PHOTO_AND_RECORD: "사진과 연결된 기록 함께 삭제",
} as const;
export function PrivacyWorkspace({
  accountId,
  scheduledDeletion = false,
}: {
  accountId: string | null;
  scheduledDeletion?: boolean;
}) {
  const [kind, setKind] = useState<PhotoTarget["kind"]>("SNAPSHOT"),
    [data, setData] = useState<Inventory | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false),
    [pending, setPending] = useState(false),
    [refresh, setRefresh] = useState(0),
    [cursor, setCursor] = useState<string | null>(null);
  const [target, setTarget] = useState<PhotoTarget | null>(null),
    [scope, setScope] = useState<PhotoScope>("PHOTO_ONLY"),
    [preview, setPreview] = useState<PhotoPreview | null>(null),
    [confirmed, setConfirmed] = useState(false),
    [blocked, setBlocked] = useState(false);
  const [terms, setTerms] = useState<ConsentTerms | null>(null),
    [consent, setConsent] = useState<ConsentStatus | null>(null),
    [termsError, setTermsError] = useState(""),
    [consentError, setConsentError] = useState("");
  const request = useRef<AbortController | null>(null),
    lock = useRef(false),
    previewHeading = useRef<HTMLHeadingElement>(null);
  const sessionChanged = useRef(false);
  const focusResult = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const resultMessage = useRef<HTMLParagraphElement>(null);
  const [withdrawConfirmed, setWithdrawConfirmed] = useState(false);
  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);
  useEffect(() => {
    if (!pending && focusResult.current) {
      focusResult.current = false;
      (resultHeading.current ?? resultMessage.current)?.focus();
    }
  }, [pending]);
  const owner = useCallback(
    <T extends { accountId: string }>(value: T) => {
      if (sessionChanged.current || value.accountId !== accountId)
        throw new PrivacyRequestError(
          "PRIVACY_ACCOUNT_CHANGED",
          "로그인 계정이 바뀌었어요. 페이지를 새로고침해 주세요.",
        );
      return value;
    },
    [accountId],
  );
  const failure = useCallback((reason: unknown) => {
    setError(reason instanceof Error ? reason.message : "처리 결과를 확인하지 못했어요.");
    if (
      reason instanceof PrivacyRequestError &&
      ["PRIVACY_SESSION_REQUIRED", "PRIVACY_ACCOUNT_CHANGED"].includes(reason.code)
    ) {
      sessionChanged.current = true;
      setData(null);
      setPreview(null);
      setTarget(null);
      setConsent(null);
      setWithdrawConfirmed(false);
      setConfirmed(false);
      setBlocked(true);
      setMessage("");
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    async function load() {
      setPreview(null);
      setConfirmed(false);
      setTarget(null);
      setError("");
      if (!accountId) {
        setData(null);
        setConsent(null);
        return;
      }
      setLoading(true);
      lock.current = true;
      try {
        const next = await privacyRequest(
          `/api/v1/privacy/photos?kind=${kind}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
          inventorySchema,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setData(owner(next));
          setBlocked(false);
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setData(null);
          failure(reason);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          lock.current = false;
        }
      }
    }
    void load();
    return () => {
      controller.abort();
      lock.current = false;
    };
  }, [accountId, kind, cursor, refresh, owner, failure]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setTerms(null);
      setConsent(null);
      setTermsError("");
      setConsentError("");
      try {
        if (accountId) {
          const value = owner(
            await privacyRequest(
              "/api/v1/privacy/consent",
              z.object({
                accountId: z.string(),
                terms: consentTermsSchema.nullable(),
                status: consentStatusSchema.nullable(),
              }),
              controller.signal,
            ),
          );
          if (!controller.signal.aborted) {
            setTerms(value.terms);
            setConsent(value.status);
            if (!value.terms)
              setTermsError(
                "현재 게시된 사진 수집·이용 동의 원문을 확인하지 못했어요. 보관 기간이나 외부 제공 여부를 임의로 안내하지 않아요.",
              );
            if (!value.status)
              setConsentError(
                "내 동의 상태를 확인하지 못했어요. 동의하지 않은 것으로 판단하지 않아요.",
              );
          }
        } else {
          const latest = await privacyRequest(
            "/api/v1/consents/terms/latest",
            consentTermsSchema,
            controller.signal,
          );
          if (!controller.signal.aborted) setTerms(latest);
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setTermsError(
            "현재 게시된 사진 수집·이용 동의 원문을 확인하지 못했어요. 보관 기간이나 외부 제공 여부를 임의로 안내하지 않아요.",
          );
          if (accountId) failure(reason);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [accountId, refresh, owner, failure]);
  async function showScope() {
    if (!target || lock.current || blocked) return;
    lock.current = true;
    setPending(true);
    setError("");
    setPreview(null);
    setConfirmed(false);
    const controller = new AbortController();
    request.current = controller;
    try {
      const next = owner(
        await privacyRequest("/api/v1/privacy/photos/preview", previewSchema, controller.signal, {
          expectedAccountId: accountId,
          target,
          scope,
        }),
      );
      if (!controller.signal.aborted) {
        setPreview(next);
      }
    } catch (reason) {
      if (!controller.signal.aborted) failure(reason);
    } finally {
      if (!controller.signal.aborted) {
        setPending(false);
        lock.current = false;
      }
    }
  }
  async function execute(jobId?: string) {
    if (lock.current || blocked || (!jobId && (!preview || !confirmed))) return;
    if (
      jobId &&
      !window.confirm(
        "화면에 표시된 요청 당시의 삭제 범위를 다시 실행할까요? 완료 확인 전까지 사진 표시는 차단돼요.",
      )
    )
      return;
    lock.current = true;
    focusResult.current = true;
    setPending(true);
    setError("");
    setMessage("");
    const controller = new AbortController();
    request.current = controller;
    try {
      const body = jobId
        ? { type: "retry", expectedAccountId: accountId, jobId, confirmedScope: true }
        : {
            type: "delete",
            expectedAccountId: accountId,
            target: preview!.target,
            scope: preview!.scope,
            confirmationToken: preview!.confirmationToken,
            confirmedScope: true,
          };
      const receipt = owner(
        await privacyRequest(
          "/api/v1/privacy/photos",
          z.object({
            accountId: z.string(),
            deleted: z.boolean(),
            jobId: z.uuid(),
            queued: z.boolean().optional(),
          }),
          controller.signal,
          body,
        ),
      );
      if (!controller.signal.aborted) {
        setPreview(null);
        setTarget(null);
        setConfirmed(false);
        setMessage(receipt.deleted ? "선택한 사진의 삭제가 완료됐어요." : "");
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        failure(reason);
        setPreview(null);
        setConfirmed(false);
      }
    } finally {
      if (!controller.signal.aborted) {
        notifyPrivacyTabs("photosChanged");
        // Even an unconfirmed response may have committed the durable deletion
        // request. Re-read pending jobs without declaring completion.
        try {
          const latest = owner(
            await privacyRequest(
              `/api/v1/privacy/photos?kind=${kind}`,
              inventorySchema,
              controller.signal,
            ),
          );
          setData(latest);
          setCursor(null);
        } catch (reason) {
          failure(reason);
        } finally {
          if (!controller.signal.aborted) {
            setPending(false);
            lock.current = false;
          }
        }
      }
    }
  }
  useEffect(() => () => request.current?.abort(), []);
  async function withdrawConsent() {
    if (!accountId || !terms || !withdrawConfirmed || lock.current || blocked) return;
    lock.current = true;
    setPending(true);
    setError("");
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = owner(
        await privacyRequest(
          "/api/v1/privacy/consent",
          z.object({ accountId: z.string(), status: consentStatusSchema }),
          controller.signal,
          { expectedAccountId: accountId, termsVersion: terms.version, withdraw: true },
        ),
      );
      if (!controller.signal.aborted) {
        setConsent(result.status);
        setWithdrawConfirmed(false);
        setMessage(
          result.status.hasValidConsent
            ? "다른 창에서 다시 동의한 기록이 있어요. 현재 동의 상태를 확인해 주세요."
            : "사진 수집 동의를 철회했어요. 새 사진을 저장하려면 다시 동의해야 해요. 기존 사진은 아래 목록에서 별도로 삭제할 수 있어요.",
        );
      }
    } catch (reason) {
      if (!controller.signal.aborted) failure(reason);
    } finally {
      if (!controller.signal.aborted) {
        setPending(false);
        lock.current = false;
      }
    }
  }
  // Process only existing, explicitly confirmed requests. Never send a new
  // deletion selection from a timer, and abort on account change/unmount.
  useEffect(() => {
    if (!accountId || blocked || !data?.jobs.length) return;
    const controller = new AbortController();
    const timer = window.setInterval(async () => {
      if (lock.current || sessionChanged.current) return;
      lock.current = true;
      try {
        if (data.jobs.some((job) => !job.retryAfter || Date.parse(job.retryAfter) <= Date.now())) {
          owner(
            await privacyRequest(
              "/api/v1/privacy/photos",
              z.object({ accountId: z.string(), completed: z.number(), failed: z.number() }),
              controller.signal,
              { type: "process", expectedAccountId: accountId },
            ),
          );
        }
        const latest = owner(
          await privacyRequest(
            `/api/v1/privacy/photos?kind=${kind}`,
            inventorySchema,
            controller.signal,
          ),
        );
        if (!controller.signal.aborted) {
          setData(latest);
          setCursor(null);
          if (latest.jobs.length < data.jobs.length) {
            setMessage("선택한 사진의 삭제가 완료됐어요.");
            notifyPrivacyTabs("photosChanged");
          }
        }
      } catch (reason) {
        if (!controller.signal.aborted) failure(reason);
      } finally {
        if (!controller.signal.aborted) lock.current = false;
      }
    }, 10000);
    return () => {
      window.clearInterval(timer);
      controller.abort();
      lock.current = false;
    };
  }, [accountId, blocked, data?.jobs, kind, cursor, owner, failure]);
  return (
    <div className="space-y-8">
      {!accountId ? (
        <section className="space-y-4 rounded-2xl bg-surface-muted p-5">
          <h2 className="text-lg font-semibold">내 사진 관리는 로그인 후 이용해요</h2>
          <p className="text-sm text-neutral-600">
            본인이 저장한 사진만 확인하고 삭제할 수 있어요.
          </p>
          <SocialAuthModal triggerLabel="로그인하고 내 사진 관리하기" />
        </section>
      ) : (
        <section aria-labelledby="privacy-list-heading" className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id="privacy-list-heading" className="text-lg font-semibold">
              내 사진
            </h2>
            <button
              type="button"
              className="min-h-11 rounded-xl px-3 text-sm text-primary-700"
              disabled={loading || pending}
              onClick={() => {
                setCursor(null);
                setRefresh((n) => n + 1);
              }}
            >
              새로고침
            </button>
          </div>
          <label className="block space-y-2 text-sm text-neutral-600">
            사진 종류
            <select
              value={kind}
              disabled={loading || pending}
              onChange={(e) => {
                setKind(kindSchema.parse(e.target.value));
                setCursor(null);
                setData(null);
              }}
              className="min-h-12 w-full rounded-xl border border-neutral-200 bg-surface p-3 text-neutral-900"
            >
              {Object.entries(photoKinds).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {loading && (
            <p role="status" className="text-sm text-neutral-600">
              사진을 불러오고 있어요…
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-xl bg-surface-muted p-4 text-sm">
              {error}
            </p>
          )}
          {(pending || message) && (
            <p ref={resultMessage} tabIndex={-1} role="status" className="text-sm text-primary-700">
              {pending ? "처리 중이에요…" : message}
            </p>
          )}
          {data && !data.items.length && (
            <div className="rounded-2xl bg-surface-muted px-5 py-10 text-center text-neutral-600">
              저장된 사진이 없어요.
            </div>
          )}
          <ul aria-label="관리할 사진 목록" className="divide-y divide-neutral-100">
            {data?.items
              .filter((item) => item.photoState !== "BLOCKED")
              .map((item) => (
                <li key={item.target.id}>
                  <label className="flex min-h-20 cursor-pointer items-center gap-4 py-4">
                    <input
                      type="radio"
                      name="privacy-photo"
                      aria-label={`${item.date} · 대상 ${item.target.id.slice(-6)}`}
                      checked={target?.id === item.target.id}
                      disabled={pending || loading || blocked}
                      onChange={() => {
                        setTarget(item.target);
                        setPreview(null);
                        setConfirmed(false);
                        setMessage("");
                      }}
                      className="h-5 w-5 shrink-0 accent-primary-700"
                    />
                    <span className="flex-1">
                      <span className="block font-semibold">{item.date}</span>
                      <span className="mt-1 block text-sm text-neutral-600">
                        {item.photoState === "DELETED"
                          ? "사진 삭제 완료 · 기록 남아 있음"
                          : item.photoState === "BLOCKED"
                            ? "삭제 예약됨 · 사진 숨김"
                            : "저장된 사진"}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
          </ul>
          {data?.nextCursor && (
            <button
              className="button-secondary w-full"
              type="button"
              disabled={pending || loading}
              onClick={() => setCursor(data.nextCursor)}
            >
              더 보기
            </button>
          )}
          {target && !preview && (
            <div className="space-y-4 rounded-2xl bg-surface-muted p-5">
              <fieldset className="space-y-1" disabled={pending || loading || blocked}>
                <legend className="mb-2 font-semibold">어디까지 삭제할까요?</legend>
                {Object.entries(scopes).map(([value, label]) => (
                  <label
                    key={value}
                    className="flex min-h-12 cursor-pointer items-center gap-3 text-sm"
                  >
                    <input
                      type="radio"
                      name="privacy-scope"
                      value={value}
                      checked={scope === value}
                      onChange={() => {
                        setScope(value as PhotoScope);
                        setPreview(null);
                        setConfirmed(false);
                      }}
                      className="h-5 w-5 shrink-0 accent-primary-700"
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <button
                className="button-primary w-full"
                disabled={pending || loading || blocked}
                onClick={() => void showScope()}
                type="button"
              >
                삭제하기
              </button>
            </div>
          )}
          {preview && (
            <section
              aria-labelledby="privacy-preview-heading"
              className="space-y-4 rounded-2xl bg-surface-muted p-5 text-sm leading-relaxed"
            >
              <h3
                ref={previewHeading}
                tabIndex={-1}
                id="privacy-preview-heading"
                className="scroll-mt-24 text-lg font-semibold"
              >
                이 사진을 삭제할까요?
              </h3>
              <p>
                {preview.date} · {scopes[preview.scope]}
              </p>
              <p>
                {preview.scope === "PHOTO_ONLY"
                  ? `사진만 지우고 연결 기록 ${preview.linkedRecords}개는 남겨요.`
                  : `사진과 연결 기록 ${preview.linkedRecords}개를 함께 지워요.`}
              </p>
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
                  삭제 범위 자세히 보기
                </summary>
                <div className="space-y-2 pt-3 text-neutral-600">
                  <p>사진 원본과 저장소에 남은 같은 사진의 버전을 삭제해요. 되돌릴 수 없어요.</p>
                  <p>
                    {preview.scope === "PHOTO_ONLY"
                      ? "관련 리포트는 유지해요."
                      : `관련 연속 기록 리포트 ${preview.milestoneReports}개가 함께 삭제될 수 있어요.`}
                  </p>
                  <p>
                    루틴·느낌 메모·관리 목표·다른 사진은 남겨요. 상담 노트에 복사한 날짜·텍스트{" "}
                    {preview.copiedNoteItems}개와 직접 적은 메모도 노트에서 따로 관리해요.
                  </p>
                  <p>기기에 내려받거나 다른 곳에 전달한 사본은 삭제되지 않아요.</p>
                </div>
              </details>
              {preview.retryAfter && (
                <p className="text-neutral-600">
                  사진은 바로 숨기고, 유효한 업로드 링크가 만료된 뒤 자동으로 삭제해요.
                </p>
              )}
              <label className="flex min-h-12 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={pending}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="h-5 w-5 shrink-0 accent-primary-700"
                />
                선택한 삭제 범위를 확인했어요
              </label>
              <button
                type="button"
                className="button-primary w-full"
                disabled={!confirmed || pending || blocked}
                onClick={() => void execute()}
              >
                삭제 요청하기
              </button>
              <button
                type="button"
                className="button-secondary w-full"
                disabled={pending}
                onClick={() => {
                  setPreview(null);
                  setConfirmed(false);
                }}
              >
                취소
              </button>
            </section>
          )}
          {!!data?.jobs.length && (
            <section
              aria-labelledby="privacy-pending-heading"
              className="space-y-3 rounded-2xl bg-primary-50 p-5 text-sm leading-relaxed"
            >
              <h2
                ref={resultHeading}
                tabIndex={-1}
                id="privacy-pending-heading"
                className="font-semibold"
              >
                삭제 예약됨 · {data.jobs.length}개
              </h2>
              <p>사진은 숨겨졌어요. 남은 처리는 자동으로 마무리해요.</p>
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center">
                  처리 일정과 삭제 범위
                </summary>
                <p className="py-3 text-neutral-600">
                  이 화면에서는 10초마다 처리 상태를 확인해요.{" "}
                  {scheduledDeletion
                    ? "화면을 닫아도 매일 정기 작업에서 처리해요."
                    : "지금은 이 화면을 열어두면 자동으로 처리해요."}{" "}
                  오류가 생기면 요청을 유지하고 다음 실행에서 다시 시도해요. 완료 전에는 삭제 완료로
                  표시하지 않아요.
                </p>
                <ul className="space-y-2">
                  {data.jobs.map((job) => (
                    <li key={job.id}>
                      {job.requestedAt.slice(0, 10)} · {scopes[job.scope]}
                      {job.retryAfter && (
                        <span className="block text-neutral-600">
                          {new Date(job.retryAfter).toLocaleString("ko-KR")} 이후 처리 가능
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          )}
        </section>
      )}
      <details className="border-t border-neutral-100 pt-3 text-sm leading-relaxed">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between font-semibold">
          사진 이용 동의 관리 <span aria-hidden="true">⌄</span>
        </summary>
        <div className="space-y-4 pt-4">
          {terms ? (
            <details>
              <summary className="flex min-h-12 cursor-pointer items-center">
                사진 수집·이용 및 국외 처리 안내 읽기
              </summary>
              <p className="whitespace-pre-wrap pt-3 text-neutral-600">{terms.contentMarkdown}</p>
              <p>시행일 · {terms.enactedAt.slice(0, 10)}</p>
            </details>
          ) : (
            <p role="status">{termsError || "안내를 불러오고 있어요…"}</p>
          )}
          {accountId && (
            <p>
              {consent
                ? `내 동의: ${consent.hasValidConsent ? "현재 버전 동의 확인" : "새 사진 저장 전 동의 필요"}`
                : consentError || "동의 상태 확인 중…"}
            </p>
          )}
          {consent?.hasValidConsent && terms && (
            <div className="space-y-3">
              <p className="text-neutral-600">
                철회하면 새 사진을 저장할 수 없어요. 기존 사진은 위에서 따로 삭제해 주세요. 이미
                발급된 업로드 링크는 만료 전까지 유효할 수 있어요.
              </p>
              <label className="flex min-h-12 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={withdrawConfirmed}
                  disabled={pending || blocked}
                  onChange={(e) => setWithdrawConfirmed(e.target.checked)}
                  className="h-5 w-5 shrink-0 accent-primary-700"
                />
                기존 사진 삭제와 범위가 다름을 확인하고 사진 수집 동의를 철회할게요
              </label>
              <button
                type="button"
                className="button-secondary w-full"
                disabled={!withdrawConfirmed || pending || blocked}
                onClick={() => void withdrawConsent()}
              >
                사진 수집·국외 처리 동의 철회
              </button>
            </div>
          )}
          <Link href="/snapshot#snapshot-recording" className="button-secondary w-full">
            사진 기록·이용 동의 확인
          </Link>
        </div>
      </details>
    </div>
  );
}
