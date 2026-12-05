"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { SocialAuthModal, LogoutButton } from "@/components/auth/SocialAuthModal";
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
export function PrivacyWorkspace({ accountId }: { accountId: string | null }) {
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
  const [withdrawConfirmed, setWithdrawConfirmed] = useState(false);
  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);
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
      owner(
        await privacyRequest(
          "/api/v1/privacy/photos",
          z.object({ accountId: z.string(), deleted: z.literal(true), jobId: z.uuid() }),
          controller.signal,
          body,
        ),
      );
      if (!controller.signal.aborted) {
        setPreview(null);
        setTarget(null);
        setConfirmed(false);
        setMessage(
          "선택한 범위의 저장소 삭제와 기록 처리가 완료됐어요. 유지하기로 한 기록과 상담 노트 사본은 남아 있어요.",
        );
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
  return (
    <div className="space-y-6">
      <section
        aria-labelledby="privacy-consent-heading"
        className="space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm leading-relaxed"
      >
        <h2 id="privacy-consent-heading" className="text-lg font-semibold">
          게시된 안내와 내 동의
        </h2>
        <p>
          개인정보 처리방침 전체의 게시된 전문·확정된 보관 기간·외부 제공 여부를 이 화면에서 모두
          확인할 수는 없어요. 확인된 동의 원문은 아래에 표시하며, 전체 개인정보 처리방침을 대신하지
          않아요.
        </p>
        {terms ? (
          <details>
            <summary className="min-h-12 cursor-pointer rounded-xl border p-3 font-semibold">
              {terms.title} · {terms.version} 원문 보기
            </summary>
            <p className="mt-3 whitespace-pre-wrap">{terms.contentMarkdown}</p>
            <p>시행일 · {terms.enactedAt.slice(0, 10)}</p>
          </details>
        ) : (
          <p role="status">{termsError || "게시된 동의 원문 확인 중…"}</p>
        )}
        {accountId ? (
          <>
            <p>
              {consent
                ? `내 동의: ${consent.hasValidConsent ? "현재 버전 동의 확인" : consent.requiresReconsent ? "새 버전 확인 필요" : "현재 버전의 유효한 동의 확인 안 됨"}`
                : consentError || "내 동의 확인 중…"}
            </p>
            {consent?.consentedAt && (
              <p>
                최근 동의 이력 · {consent.consentedAt.slice(0, 10)} · 버전{" "}
                {consent.consentedVersion}
              </p>
            )}
            {consent?.hasValidConsent && terms && (
              <div className="space-y-3 rounded-xl border p-3">
                <p>
                  사진 수집 동의를 철회하면 새 전송 링크 발급과 기록 완료를 중단해요. 이미 발급된
                  전송 링크는 만료 전까지 유효할 수 있어요. 기존 사진·기록은 자동으로 삭제되지
                  않으며, 아래 목록에서 대상을 선택해 삭제하거나 회원 탈퇴로 정리할 수 있어요.
                </p>
                <label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={withdrawConfirmed}
                    disabled={pending || blocked}
                    onChange={(event) => setWithdrawConfirmed(event.target.checked)}
                    className="h-5 w-5"
                  />
                  기존 사진 삭제와 범위가 다름을 확인하고 사진 수집 동의를 철회할게요
                </label>
                <button
                  type="button"
                  className="button-secondary w-full"
                  disabled={!withdrawConfirmed || pending || blocked}
                  onClick={() => void withdrawConsent()}
                >
                  {pending ? "철회 처리 중…" : "사진 수집·국외 처리 동의 철회"}
                </button>
              </div>
            )}
            <p>
              기존 사진 이용 동의는 문진에서 확인·진행해요. 이 화면의 삭제는 동의 철회나 약관 변경을
              대신하지 않아요. 별도의 동의 철회 설정은 현재 제공 여부를 확인하지 못했어요.
            </p>
          </>
        ) : (
          <p>동의 상태와 저장된 사진 목록은 로그인 후 본인 계정으로 확인해요.</p>
        )}
        <Link href="/snapshot#snapshot-recording" className="button-secondary w-full">
          사진 기록·이용 동의 확인
        </Link>
      </section>
      {!accountId ? (
        <section className="space-y-3 rounded-2xl bg-primary-50 p-4">
          <h2 className="font-semibold">내 사진 관리는 로그인 후 이용해요</h2>
          <p className="text-sm">
            다른 사람의 사진이나 서버 저장 사진을 체험 데이터로 대신 보여주지 않아요. 기기에서 고른
            미저장 체험 사진은 해당 화면에서 비우거나 닫아 주세요.
          </p>
          <SocialAuthModal triggerLabel="로그인하고 내 사진 관리하기" />
        </section>
      ) : (
        <>
          <section aria-labelledby="privacy-list-heading" className="space-y-4">
            <h2 id="privacy-list-heading" className="text-lg font-semibold">
              내 사진에서 직접 선택
            </h2>
            <p className="text-sm leading-relaxed">
              목록에는 날짜와 사진 종류만 표시해요. 사진을 열지 않아도 삭제 범위를 확인할 수 있어요.
              업로드만 하고 기록을 마치지 않은 사진은 업로드 사진 목록에서 확인해요.
            </p>
            <label className="block space-y-2 text-sm font-semibold">
              사진 종류
              <select
                value={kind}
                disabled={loading || pending}
                onChange={(e) => {
                  setKind(kindSchema.parse(e.target.value));
                  setCursor(null);
                  setData(null);
                }}
                className="min-h-12 w-full rounded-xl border bg-surface p-3"
              >
                {Object.entries(photoKinds).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="button-secondary w-full"
              disabled={loading || pending}
              onClick={() => {
                setCursor(null);
                setRefresh((n) => n + 1);
              }}
            >
              목록과 처리 상태 다시 확인
            </button>
            {loading && <p role="status">내 사진 목록 확인 중…</p>}
            {error && (
              <p role="alert" className="rounded-xl border border-status-danger p-4 text-sm">
                {error}
              </p>
            )}
            <p role="status" className="text-sm">
              {pending ? "요청 처리 중… 완료 안내가 나올 때까지 결과를 확인해 주세요." : message}
            </p>
            {data && !data.items.length && (
              <p className="rounded-xl bg-surface-muted p-4 text-sm">
                이 목록에 저장된 사진이 없어요. 다른 사진 종류도 직접 확인할 수 있어요.
              </p>
            )}
            <ul aria-label="관리할 사진 목록" className="space-y-3">
              {data?.items.map((item) => (
                <li key={item.target.id}>
                  <label className="flex min-h-12 items-center gap-3 rounded-xl border p-4 text-sm">
                    <input
                      type="radio"
                      name="privacy-photo"
                      checked={target?.id === item.target.id}
                      disabled={pending || loading || blocked || item.photoState === "BLOCKED"}
                      onChange={() => {
                        setTarget(item.target);
                        setPreview(null);
                        setConfirmed(false);
                        setMessage("");
                      }}
                      className="h-11 w-11 shrink-0 accent-primary-700"
                    />
                    <span>
                      {item.date} · {photoKinds[item.target.kind]} · 대상 {item.target.id.slice(-6)}
                      <span className="mt-1 block">
                        {item.photoState === "DELETED"
                          ? "원본 삭제 완료 · 남은 기록 관리 가능"
                          : item.photoState === "BLOCKED"
                            ? "삭제 요청됨 · 사진 표시 차단"
                            : "삭제 요청 전"}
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
                다음 사진 목록
              </button>
            )}
            <fieldset
              className="space-y-3 rounded-xl border p-4"
              disabled={!target || pending || loading || blocked}
            >
              <legend className="px-1 text-sm font-semibold">삭제할 범위 고르기</legend>
              {Object.entries(scopes).map(([value, label]) => (
                <label key={value} className="flex min-h-12 items-center gap-3 text-sm">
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
                    className="h-11 w-11 shrink-0 accent-primary-700"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <button
              className="button-secondary w-full"
              disabled={!target || pending || loading || blocked}
              onClick={() => void showScope()}
              type="button"
            >
              선택한 대상의 삭제 범위 확인
            </button>
            {preview && (
              <section
                aria-labelledby="privacy-preview-heading"
                className="space-y-3 rounded-2xl border border-primary-300 bg-primary-50 p-4 text-sm leading-relaxed"
              >
                <h3
                  ref={previewHeading}
                  tabIndex={-1}
                  id="privacy-preview-heading"
                  className="scroll-mt-24 font-semibold"
                >
                  삭제 전 실제 범위 확인
                </h3>
                <p>
                  {preview.date} · {photoKinds[preview.target.kind]} · {scopes[preview.scope]}
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>원본 사진 1개와 저장소에 남은 같은 사진의 버전들을 삭제해요.</li>
                  <li>
                    {preview.scope === "PHOTO_ONLY"
                      ? `연결된 일일 기록·문진/분석 기록 ${preview.linkedRecords}개와 관련 리포트는 유지해요. 날짜·관리 안내가 남고 사진만 다시 표시하지 않아요.`
                      : `연결된 일일 기록·문진/분석 기록 ${preview.linkedRecords}개도 삭제해요. 해당 분석 결과·추천 연결과 관련 연속 기록 리포트 ${preview.milestoneReports}개가 함께 삭제될 수 있어요.`}
                  </li>
                  <li>루틴 제품·사용 체크·날짜별 느낌 메모·관리 목표·다른 사진은 지우지 않아요.</li>
                  <li>
                    상담 노트에 이미 복사한 날짜·텍스트 {preview.copiedNoteItems}개와 직접 적은
                    메모는 그대로 남아요. 원본 삭제와 별도로 노트에서 직접 수정·삭제해 주세요.
                    노트에는 사진 원본이 복사되지 않아요.
                  </li>
                </ul>
                {preview.retryAfter && (
                  <p>
                    현재 업로드 링크나 분석이 유효해 바로 완료하지 못할 수 있어요. 삭제 요청을
                    접수하면 사진 표시는 차단하고,{" "}
                    {new Date(preview.retryAfter).toLocaleString("ko-KR")} 이후 다시 시도할 수
                    있어요.
                  </p>
                )}
                <p>
                  삭제는 되돌릴 수 없어요. 저장소나 기록 처리가 일부 실패하면 완료로 표시하지 않으며
                  사진 표시를 차단한 상태에서 같은 범위로 다시 시도해요. 이미 기기에 내려받거나 다른
                  곳에 전달한 사본까지 지우지는 못해요.
                </p>
                <label className="flex min-h-12 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={pending}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="h-11 w-11 shrink-0 accent-primary-700"
                  />
                  선택한 대상과 삭제·유지되는 범위를 확인했어요
                </label>
                <button
                  type="button"
                  className="button-primary w-full"
                  disabled={!confirmed || pending || blocked}
                  onClick={() => void execute()}
                >
                  확인한 범위로 삭제 요청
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
                  삭제 취소
                </button>
              </section>
            )}
          </section>
          <section
            aria-labelledby="privacy-pending-heading"
            className="space-y-3 rounded-2xl border p-4 text-sm"
          >
            <h2 id="privacy-pending-heading" className="text-lg font-semibold">
              대기 중인 삭제
            </h2>
            <p>
              삭제 요청 후 실패해도 원본 사진을 다시 표시하지 않아요. 완료로 안내되지 않은 대상은
              아래에서 같은 범위로 다시 시도해 주세요.
            </p>
            {data && !data.jobs.length && <p>대기 중인 삭제 요청이 없어요.</p>}
            <ul className="space-y-3">
              {data?.jobs.map((job) => (
                <li key={job.id} className="space-y-2 rounded-xl bg-surface-muted p-3">
                  <p>
                    {job.requestedAt.slice(0, 10)} 요청 · 대상 {job.targetId.slice(-6)} ·{" "}
                    {photoKinds[job.kind]} · {scopes[job.scope]}
                  </p>
                  <button
                    type="button"
                    className="button-secondary w-full"
                    disabled={pending || loading || blocked}
                    onClick={() => void execute(job.id)}
                  >
                    이 범위의 삭제 다시 시도
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <LogoutButton />
        </>
      )}
    </div>
  );
}
