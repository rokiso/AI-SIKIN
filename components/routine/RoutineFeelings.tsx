"use client";
import { concernConsultation } from "@/lib/guide/concerns";
import type { RoutineData } from "@/lib/routine/types";
export function RoutineFeelings({
  memo,
  savedNote,
  recentNotes,
  isMember,
  disabled,
  change,
  save,
}: {
  memo: string;
  savedNote: string;
  recentNotes: RoutineData["recentNotes"];
  isMember: boolean;
  disabled: boolean;
  change: (value: string) => void;
  save: () => void;
}) {
  return (
    <section aria-labelledby="routine-feeling-heading" className="space-y-3">
      <h2 id="routine-feeling-heading" tabIndex={-1} className="text-lg font-semibold">
        오늘 사용 후 느낀 점
      </h2>
      <p id="routine-causality" className="text-sm leading-relaxed text-neutral-600">
        당김·번들거림·따가움과 사용 시점, 달라진 환경 등을 적어보세요. 함께 사용한 제품·세안·환경 등
        여러 요인이 있을 수 있어요. 특정 제품이 원인이라고 자동 판단하지 않아요.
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
        onChange={(event) => change(event.target.value)}
        className="min-h-24 w-full rounded-xl border border-neutral-300 bg-surface p-3 text-sm"
      />
      <p className="text-xs text-neutral-600">
        {memo.length}/500 · 작성만으로 저장되지 않아요. 빈 내용으로 저장하면 오늘 메모를 지워요.
      </p>
      <button
        type="button"
        disabled={disabled || memo === savedNote}
        onClick={save}
        className="button-primary w-full"
      >
        {isMember ? "느낌 메모 계정에 저장" : "느낌 메모 체험에 반영"}
      </button>
      <p className="rounded-xl bg-surface-muted p-4 text-sm leading-relaxed">
        {concernConsultation}
      </p>
      <h3 className="font-semibold">최근 느낌 메모 · 최대 7건</h3>
      {!recentNotes.length ? (
        <p className="text-sm text-neutral-600">아직 저장한 느낌 메모가 없어요.</p>
      ) : (
        <ul className="space-y-3">
          {recentNotes.map((item) => (
            <li key={item.date} className="rounded-xl border border-neutral-200 p-4 text-sm">
              <time dateTime={item.date} className="font-medium">
                {item.date}
              </time>
              <p className="mt-2 whitespace-pre-wrap leading-relaxed">{item.note}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
