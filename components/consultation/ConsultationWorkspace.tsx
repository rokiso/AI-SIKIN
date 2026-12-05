"use client";
import { useEffect, useRef, useState } from "react";
import { SocialAuthModal } from "@/components/auth/SocialAuthModal";
import { loadNote, saveNote, NoteRequestError } from "@/lib/consultation/client";
import {
  emptyFields,
  formatNote,
  noteFields,
  noteSchema,
  type ConsultationNote,
  type NoteState,
  type Excerpt,
  sourceKey,
} from "@/lib/consultation/types";
import { RecordSelector } from "./RecordSelector";

const blankNote = (): ConsultationNote => ({ fields: emptyFields(), excerpts: [] });
export function ConsultationWorkspace({
  isMember,
  offeredSources,
}: {
  isMember: boolean;
  offeredSources?: Excerpt[];
}) {
  const [saved, setSaved] = useState<NoteState | null>(
    isMember ? null : { revision: 0, note: null },
  );
  const [draft, setDraft] = useState<ConsultationNote>(blankNote);
  const [loading, setLoading] = useState(isMember);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [message, setMessage] = useState("");
  const [review, setReview] = useState(false);
  const [copyFallback, setCopyFallback] = useState(false);
  const work = useRef<AbortController | null>(null);
  const lock = useRef(false);
  const preview = useRef<HTMLElement>(null);
  const copyText = useRef<HTMLTextAreaElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved?.note ?? blankNote());
  const hasContent = Object.values(draft.fields).some((x) => x.trim()) || draft.excerpts.length > 0;
  const text = formatNote(draft);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!isMember) return;
    const controller = new AbortController();
    work.current = controller;
    lock.current = true;
    async function load() {
      setLoading(true);
      setError("");
      setMessage("");
      try {
        const next = await loadNote(controller.signal);
        if (!controller.signal.aborted) {
          setSaved(next);
          setDraft(next.note ?? blankNote());
          setBlocked(false);
          setReview(false);
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "노트를 불러오지 못했어요.");
          setBlocked(true);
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
  }, [isMember, refresh]);
  useEffect(() => () => work.current?.abort(), []);
  useEffect(() => {
    if (!dirty) return;
    const leave = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
  function reload() {
    if (
      dirty &&
      !window.confirm(
        "현재 입력 내용은 불러온 노트로 바뀌어요. 필요한 내용은 먼저 복사해 두세요. 저장된 노트를 다시 불러올까요?",
      )
    )
      return;
    if (lock.current) return;
    lock.current = true;
    setRefresh((value) => value + 1);
  }
  async function mutate(type: "save" | "clear") {
    if (!isMember || !saved || blocked || lock.current) return;
    if (
      type === "clear" &&
      !window.confirm(
        "계정에 저장한 상담 노트와 현재 입력을 비울까요? 원본 루틴·느낌 메모·피부 기록은 지우지 않아요.",
      )
    )
      return;
    const parsed = noteSchema.safeParse(draft);
    if (!parsed.success) {
      setError("입력 길이와 선택한 기록 수를 확인해 주세요.");
      return;
    }
    lock.current = true;
    setPending(true);
    setError("");
    setMessage("");
    const controller = new AbortController();
    work.current = controller;
    try {
      const next = await saveNote(
        type === "clear"
          ? { type, revision: saved.revision }
          : { type, revision: saved.revision, note: parsed.data },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setSaved(next);
        setDraft(next.note ?? blankNote());
        setMessage(
          type === "clear"
            ? "계정 노트를 비웠어요. 원본 기록은 유지해요."
            : "현재 로그인 계정에 저장했어요.",
        );
        if (type === "clear") setReview(false);
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        setError(
          reason instanceof Error
            ? reason.message
            : "저장 결과를 확인하지 못했어요. 입력을 복사해 두고 다시 불러와 주세요.",
        );
        setBlocked(
          !(
            reason instanceof NoteRequestError &&
            ["INVALID_NOTE_INPUT", "SOURCE_CHANGED", "SOURCE_UNAVAILABLE"].includes(reason.code)
          ),
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setPending(false);
        lock.current = false;
      }
    }
  }
  async function copy() {
    setMessage("");
    try {
      await navigator.clipboard.writeText(text);
      setCopyFallback(false);
      setMessage("현재 정리한 내용을 복사했어요. 붙여넣을 곳을 직접 확인해 주세요.");
    } catch {
      setCopyFallback(true);
      setMessage("자동 복사가 되지 않았어요. 아래 복사용 내용을 선택해 직접 복사해 주세요.");
      requestAnimationFrame(() => {
        copyText.current?.focus();
        copyText.current?.select();
      });
    }
  }
  return (
    <div id="consultation-workspace" className="space-y-6 break-words">
      <section
        aria-labelledby="note-mode-heading"
        className="space-y-3 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed"
      >
        <h2 id="note-mode-heading" className="font-semibold text-primary-800">
          {isMember ? "로그인 계정에 직접 저장하는 노트" : "로그인 전 · 이 화면에서만 작성"}
        </h2>
        <p className="text-sm text-neutral-600">
          {isMember ? "내 계정에 저장하는 공간이에요." : "로그인 전에는 계정에 저장되지 않아요."}
        </p>
        <details>
          <summary className="disclosure-heading">
            저장 방식 안내<span aria-hidden="true">⌄</span>
          </summary>

          <p>
            {isMember
              ? "저장 버튼을 눌렀을 때만 현재 계정에 저장해요. 기존 기록은 직접 고른 내용만 담고 자동 전송하지 않아요."
              : "이 화면을 나가거나 새로고침하면 입력이 사라져요. 기기나 서버에 저장하지 않아요. 계정 저장과 기존 기록 선택은 로그인 후 이용할 수 있어요. 필요한 내용은 먼저 복사해 두세요."}
          </p>
          <p>
            건강과 관련된 개인 내용이 담길 수 있어요. 주민등록번호·연락처 등 불필요한 정보는 적지
            마세요. 복사·인쇄한 내용은 직접 관리하고, 공용 기기에서는 사용 후 계정 노트를 비우거나
            로그아웃해 주세요.
          </p>
        </details>
        {!isMember && <SocialAuthModal triggerLabel="로그인하고 계정 노트 이용하기" />}
      </section>
      {offeredSources && (
        <section
          aria-label="돌아보기에서 직접 고른 기록"
          className="space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm"
        >
          <p>
            돌아보기에서 고른 {offeredSources.length}개 기록만 추가할 수 있어요. 기존 노트의 입력은
            유지하며, 계정 저장은 아래 저장 버튼을 눌렀을 때만 해요. 사진은 포함하지 않아요.
          </p>
          <button
            type="button"
            className="button-secondary w-full"
            disabled={loading || pending || blocked || !saved || !offeredSources.length}
            onClick={() => {
              const additions = offeredSources.filter(
                (source) => !draft.excerpts.some((old) => sourceKey(source) === sourceKey(old)),
              );
              if (draft.excerpts.length + additions.length > 20) {
                setError(
                  "노트에는 최대 20개를 포함할 수 있어요. 기존 선택 항목을 먼저 정리해 주세요.",
                );
                return;
              }
              setError("");
              setDraft({ ...draft, excerpts: [...draft.excerpts, ...additions] });
              setReview(false);
              setMessage(
                "직접 고른 기록을 현재 노트 초안에 추가했어요. 내용을 확인한 뒤 저장해 주세요.",
              );
            }}
          >
            직접 고른 기록을 노트 초안에 추가
          </button>
        </section>
      )}
      {loading && <p role="status">계정 노트 불러오는 중…</p>}
      {error && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-neutral-200 p-4 text-sm leading-relaxed"
        >
          <p>{error}</p>
          <p>입력은 자동으로 버리지 않아요. 필요한 초안은 복사한 뒤 다시 불러와 주세요.</p>
        </div>
      )}
      {isMember && (
        <button
          type="button"
          disabled={loading || pending}
          onClick={reload}
          className="button-secondary w-full"
        >
          저장된 노트 다시 불러오기
        </button>
      )}
      <p role="status" aria-atomic="true" className="text-sm leading-relaxed">
        {pending
          ? "변경을 저장하고 있어요…"
          : message ||
            (dirty
              ? "아직 저장하지 않은 입력이 있어요."
              : saved?.note
                ? "저장된 노트예요. 수정 후 저장 버튼을 눌러 주세요."
                : isMember && !saved
                  ? "저장된 노트는 아직 확인하지 못했어요. 입력은 현재 화면에 남겨둘 수 있어요."
                  : "아직 저장한 상담 노트가 없어요. 필요한 항목만 적어도 괜찮아요.")}
      </p>
      <form
        aria-label="상담 준비 노트 작성"
        onSubmit={(event) => {
          event.preventDefault();
          void mutate("save");
        }}
        className="space-y-5"
      >
        <fieldset disabled={loading || pending} className="min-w-0 space-y-5">
          <legend className="mb-3 text-lg font-semibold">관찰한 내용과 질문</legend>
          {noteFields.map((field) => (
            <div key={field.key} className="space-y-2">
              <label htmlFor={`note-${field.key}`} className="block text-sm font-semibold">
                {field.key === "questions" ? "궁금한 점 · " : "관찰·기억 · "}
                {field.label}
              </label>
              <p id={`note-${field.key}-hint`} className="text-xs leading-relaxed text-neutral-600">
                {field.hint} 선택 항목 · {field.max}자까지
              </p>
              <textarea
                id={`note-${field.key}`}
                aria-describedby={`note-${field.key}-hint`}
                rows={field.key === "onset" ? 2 : 4}
                maxLength={field.max}
                value={draft.fields[field.key]}
                onChange={(e) =>
                  setDraft({ ...draft, fields: { ...draft.fields, [field.key]: e.target.value } })
                }
                className="min-h-12 w-full min-w-0 rounded-xl border border-neutral-300 bg-surface p-3 text-sm"
              />
            </div>
          ))}
        </fieldset>
        {isMember && saved && (
          <RecordSelector
            selected={draft.excerpts}
            change={(excerpts) => setDraft({ ...draft, excerpts })}
            disabled={loading || pending}
          />
        )}
        {isMember && (
          <button
            type="submit"
            className="button-primary w-full"
            disabled={loading || pending || blocked || !saved || !hasContent || !dirty}
          >
            {pending ? "계정 노트 처리 중…" : "계정에 노트 저장"}
          </button>
        )}
      </form>
      <section
        className="space-y-3 border-t border-neutral-200 pt-5"
        aria-labelledby="note-export-heading"
      >
        <h2 id="note-export-heading" className="text-lg font-semibold">
          내가 정리한 내용 확인
        </h2>
        <p className="text-sm leading-relaxed">
          현재 입력과 직접 선택한 기록만 복사·인쇄해요. 저장 전 초안도 포함돼요. 병원이나 다른
          사람에게 자동 전송하지 않아요.
        </p>
        <button
          type="button"
          className="button-secondary w-full"
          disabled={!hasContent || loading || pending}
          onClick={() => {
            setReview(true);
            requestAnimationFrame(() => preview.current?.focus());
          }}
        >
          정리한 내용 확인하기
        </button>
        {review && (
          <>
            <p className="text-xs leading-relaxed text-neutral-600">
              아래 내용을 확인한 뒤 복사·인쇄해 주세요. 인쇄 설정의 머리글·바닥글과 저장 위치도
              확인해 주세요.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="button-secondary flex-1" onClick={() => void copy()}>
                내용 복사
              </button>
              <button
                type="button"
                className="button-secondary flex-1"
                onClick={() => window.print()}
              >
                노트 인쇄
              </button>
            </div>
          </>
        )}
        {copyFallback && (
          <label className="block text-sm font-semibold">
            직접 복사할 내용
            <textarea
              ref={copyText}
              readOnly
              rows={8}
              value={text}
              className="mt-2 w-full min-w-0 rounded-xl border border-neutral-300 p-3 text-sm"
            />
          </label>
        )}
        {isMember && saved?.note && (
          <button
            type="button"
            disabled={loading || pending || blocked}
            onClick={() => void mutate("clear")}
            className="button-secondary w-full"
          >
            계정 노트 비우기
          </button>
        )}
        {!isMember && hasContent && (
          <button
            type="button"
            className="button-secondary w-full"
            onClick={() => {
              if (window.confirm("이 화면의 입력을 모두 비울까요?")) {
                setDraft(blankNote());
                setReview(false);
                setCopyFallback(false);
                setMessage("이 화면의 입력을 비웠어요.");
              }
            }}
          >
            이 화면의 입력 비우기
          </button>
        )}
      </section>
      <article
        ref={preview}
        id="consultation-print"
        tabIndex={-1}
        aria-label="정리한 상담 노트"
        className={`${review ? "" : "hidden "}rounded-2xl border border-neutral-200 p-4 print:block`}
      >
        <h2 className="mb-4 text-lg font-semibold">상담에 가져갈 내용</h2>
        <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">
          {text}
        </pre>
      </article>
    </div>
  );
}
