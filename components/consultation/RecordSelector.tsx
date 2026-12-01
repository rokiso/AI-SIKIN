"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { loadSources } from "@/lib/consultation/client";
import { sourceKey, type Excerpt } from "@/lib/consultation/types";

export function RecordSelector({
  selected,
  change,
  disabled,
}: {
  selected: Excerpt[];
  change: (next: Excerpt[]) => void;
  disabled: boolean;
}) {
  const [sources, setSources] = useState<Excerpt[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const work = useRef<AbortController | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => () => work.current?.abort(), []);
  async function load() {
    if (loading) return;
    const controller = new AbortController();
    work.current = controller;
    setLoading(true);
    setError("");
    try {
      const next = await loadSources(controller.signal);
      if (!controller.signal.aborted) setSources(next);
    } catch (reason) {
      if (!controller.signal.aborted)
        setError(
          reason instanceof Error
            ? reason.message
            : "기록을 불러오지 못했어요. 다시 시도해 주세요.",
        );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  return (
    <section
      aria-labelledby="note-records-heading"
      className="space-y-3 rounded-2xl border border-neutral-200 p-4"
    >
      <h2 id="note-records-heading" className="text-lg font-semibold">
        직접 선택한 기존 기록
      </h2>
      <p className="text-sm leading-relaxed">
        체크한 항목만 노트에 담아요. 전체 자동 가져오기는 하지 않아요. 제품은 등록 정보, 느낌 메모는
        최근 30개, 피부 기록은 최근 30개의 날짜만 확인해요. 사진과 자동 분석 문구는 가져오지 않아요.
      </p>
      <p role="status" className="text-sm text-neutral-600">
        포함한 기록 {selected.length}/20개
      </p>
      {!selected.length ? (
        <p className="text-sm">
          아직 포함한 기록이 없어요. 선택하지 않고 직접 적기만 해도 괜찮아요.
        </p>
      ) : (
        <ul className="space-y-3" aria-label="노트에 포함할 기록">
          {selected.map((s) => (
            <li key={sourceKey(s)} className="rounded-xl bg-surface-muted p-3 text-sm">
              <p className="font-semibold">{s.title}</p>
              <p className="mt-2 whitespace-pre-wrap">{s.text}</p>
              <button
                type="button"
                disabled={disabled}
                className="button-secondary mt-3 w-full"
                aria-label={`${s.title} 노트에서 빼기`}
                onClick={() => {
                  change(selected.filter((x) => sourceKey(x) !== sourceKey(s)));
                  requestAnimationFrame(() => opener.current?.focus());
                }}
              >
                노트에서 빼기
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        ref={opener}
        type="button"
        disabled={disabled || loading}
        onClick={() => void load()}
        className="button-secondary w-full"
      >
        {loading
          ? "기록 불러오는 중…"
          : sources
            ? "선택할 기록 새로 불러오기"
            : "기록에서 선택하기"}
      </button>
      {error && (
        <p role="alert" className="text-sm leading-relaxed">
          {error} 위 버튼으로 다시 시도할 수 있어요. 노트의 선택 내용은 유지해요.
        </p>
      )}
      {sources && (
        <div className="space-y-3">
          {!sources.length && (
            <p role="status" className="text-sm">
              선택할 기존 기록이 없어요. 노트를 직접 적거나 루틴·피부 기록을 먼저 남겨보세요.
            </p>
          )}
          {(
            [
              ["PRODUCT", "루틴에 등록한 제품"],
              ["FEELING", "기존 느낌 메모"],
              ["SNAPSHOT", "피부 사진 기록 날짜"],
            ] as const
          ).map(([kind, label]) => (
            <details key={kind} className="rounded-xl border border-neutral-200 p-3">
              <summary className="min-h-12 cursor-pointer text-sm font-semibold">
                {label} · {sources.filter((s) => s.ref.kind === kind).length}개
              </summary>
              <div className="mt-3 space-y-3">
                {!sources.some((s) => s.ref.kind === kind) && (
                  <p className="text-sm">이 종류의 기록이 없어요.</p>
                )}
                {sources
                  .filter((s) => s.ref.kind === kind)
                  .map((s) => {
                    const checked = selected.some((x) => sourceKey(x) === sourceKey(s));
                    return (
                      <label
                        key={sourceKey(s)}
                        className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl bg-surface-muted p-3 text-sm"
                      >
                        <input
                          type="checkbox"
                          className="mt-1 h-5 w-5 shrink-0 accent-primary-700"
                          disabled={disabled || (!checked && selected.length >= 20)}
                          checked={checked}
                          onChange={() =>
                            change(
                              checked
                                ? selected.filter((x) => sourceKey(x) !== sourceKey(s))
                                : [...selected, s],
                            )
                          }
                        />
                        <span className="min-w-0">
                          <span className="block font-semibold">{s.title}</span>
                          <span className="mt-2 block whitespace-pre-wrap">{s.text}</span>
                        </span>
                      </label>
                    );
                  })}
              </div>
            </details>
          ))}
          <p className="text-xs leading-relaxed text-neutral-600">
            노트에는 선택할 당시의 내용을 남겨요. 이후 원본을 바꿔도 자동 갱신하지 않아요. 새 내용이
            필요하면 노트에서 빼고 다시 선택해 주세요.
          </p>
          <button
            type="button"
            className="button-secondary w-full"
            onClick={() => {
              setSources(null);
              requestAnimationFrame(() => opener.current?.focus());
            }}
          >
            선택할 기록 접기
          </button>
          <div className="flex gap-2">
            <Link href="/routine" className="button-secondary flex-1">
              루틴 보기
            </Link>
            <Link href="/snapshot" className="button-secondary flex-1">
              피부 기록 보기
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
