"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { csatCategories, csatResultSchema, type CsatAction } from "@/lib/diagnostic/csat-types";

export function CsatSurveyModal({
  firstReportId,
  finish,
}: {
  firstReportId: string;
  finish: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef(true),
    lock = useRef(false);
  const pending = useRef<CsatAction | null>(null);
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState<keyof typeof csatCategories | "">("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    active.current = true;
    const origin = document.activeElement,
      node = dialog.current;
    node?.showModal();
    return () => {
      active.current = false;
      node?.close();
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus();
    };
  }, []);
  async function send(action: CsatAction["action"], retry = false) {
    if (lock.current || (action === "SUBMIT" && !rating)) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const input: CsatAction =
      retry && pending.current
        ? pending.current
        : action === "SUBMIT"
          ? {
              action,
              firstReportId,
              rating,
              ...(category ? { satisfiedCategory: category } : {}),
              feedbackComment: comment.trim(),
              idempotencyKey: crypto.randomUUID(),
            }
          : { action, firstReportId, idempotencyKey: crypto.randomUUID() };
    pending.current = input;
    try {
      const response = await fetch("/api/v1/diagnostics/csat/responses", {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error("CSAT write failed");
      const result: unknown = await response.json();
      if (
        !result ||
        typeof result !== "object" ||
        !("success" in result) ||
        result.success !== true ||
        !("data" in result)
      )
        throw new Error("Invalid CSAT response");
      csatResultSchema.parse(result.data);
      if (active.current)
        finish(
          action === "SUBMIT"
            ? "소중한 의견 감사합니다!"
            : action === "DISMISS_PERMANENT"
              ? "이 설문을 다시 보여드리지 않을게요."
              : "24시간 뒤에 다시 여쭤볼게요.",
        );
    } catch {
      if (active.current) setError("선택을 저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="csat-title"
      aria-describedby="csat-description"
      aria-modal="true"
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = dialog.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)",
        );
        const targets = Array.from(controls ?? []).filter(
          (node) => node.tabIndex >= 0 && node.getClientRects().length > 0,
        );
        const first = targets[0],
          last = targets.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        void send("DISMISS_TEMPORARY");
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto break-keep rounded-2xl border border-neutral-200 bg-surface p-5 text-neutral-900 backdrop:bg-neutral-900/40 [overflow-wrap:anywhere]"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id="csat-title" className="pt-2 text-xl font-bold">
          미루비아가 도움이 됐나요?
        </h2>
        <button
          autoFocus
          type="button"
          aria-label="설문 다음에 하기"
          disabled={busy}
          onClick={() => void send("DISMISS_TEMPORARY")}
          className="icon-button shrink-0"
        >
          <X size={22} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      <p id="csat-description" className="mt-2 text-sm leading-relaxed text-neutral-600">
        첫 결과를 받은 지 14일이 지났어요. 성분 안내와 시술 가이드에 대한 의견을 들려주세요.
      </p>
      <form
        className="mt-5 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void send("SUBMIT");
        }}
      >
        <fieldset disabled={busy} className="space-y-3">
          <legend className="text-sm font-semibold">얼마나 만족하셨나요? (필수)</legend>
          <div className="grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <label
                key={value}
                className={`relative flex min-h-12 cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold ${rating === value ? "border-primary-700 bg-primary-50 text-primary-800" : "border-neutral-200"}`}
              >
                <input
                  type="radio"
                  name="csat-rating"
                  value={value}
                  checked={rating === value}
                  onChange={() => setRating(value)}
                  aria-label={`${value}점${value === 1 ? ": 매우 불만족" : value === 5 ? ": 매우 만족" : ""}`}
                  className="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-xl"
                />
                <span aria-hidden="true">{value}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-between text-xs text-neutral-600">
            <span>1점 · 매우 불만족</span>
            <span>5점 · 매우 만족</span>
          </div>
        </fieldset>
        <fieldset disabled={busy} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="csat-category" className="text-sm font-semibold">
              도움이 된 부분 (선택)
            </label>
            <select
              id="csat-category"
              value={category}
              onChange={(event) => {
                const value = event.target.value;
                if (!value || value in csatCategories)
                  setCategory(value as keyof typeof csatCategories | "");
              }}
              className="min-h-12 w-full rounded-xl border border-neutral-300 bg-surface px-3 py-2"
            >
              <option value="">선택하지 않음</option>
              {Object.entries(csatCategories).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="csat-comment" className="text-sm font-semibold">
              한 줄 의견 (선택)
            </label>
            <textarea
              id="csat-comment"
              rows={2}
              maxLength={100}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              aria-describedby="csat-comment-help"
              className="min-h-20 w-full rounded-xl border border-neutral-300 bg-surface px-3 py-2"
            />
            <div className="flex justify-between gap-3 text-xs text-neutral-600">
              <p id="csat-comment-help">이름·연락처·진료 정보는 적지 마세요.</p>
              <span className="shrink-0">{comment.length}/100</span>
            </div>
          </div>
        </fieldset>
        <p className="text-xs leading-relaxed text-neutral-600">
          응답은 서비스 개선을 위해 계정에 보관하며, 회원 탈퇴 시 함께 삭제해요. 참여는 선택이에요.
        </p>
        {error && (
          <div role="alert" className="space-y-2 text-sm">
            <p>{error}</p>
            <button
              type="button"
              className="button-secondary w-full"
              disabled={busy}
              onClick={() => pending.current && void send(pending.current.action, true)}
            >
              같은 선택 다시 시도
            </button>
            <button
              type="button"
              className="min-h-12 w-full underline"
              disabled={busy}
              onClick={() =>
                finish("선택을 저장하지 않고 닫았어요. 다음 방문에 다시 보일 수 있어요.")
              }
            >
              저장하지 않고 닫기
            </button>
          </div>
        )}
        <button
          type="submit"
          disabled={busy || !rating}
          aria-busy={busy}
          className="button-primary w-full"
        >
          {busy ? "저장하고 있어요…" : "평가 제출하기"}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void send("DISMISS_TEMPORARY")}
            className="button-secondary"
          >
            다음에 하기
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void send("DISMISS_PERMANENT")}
            className="min-h-12 rounded-xl text-sm text-neutral-600 underline"
          >
            다시 보지 않기
          </button>
        </div>
      </form>
    </dialog>
  );
}
