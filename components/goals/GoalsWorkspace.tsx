"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SocialAuthModal } from "@/components/auth/SocialAuthModal";
import {
  goalExamples,
  goalInputSchema,
  goalsSchema,
  goalStatuses,
  type GoalInput,
  type GoalState,
  type SkinGoal,
} from "@/lib/goals/types";
import {
  goalsTrialKey,
  readGoalTrial,
  writeGoalTrial,
  loadGoals,
  persistGoals,
  GoalsRequestError,
} from "@/lib/goals/client";
import { GoalActivity } from "./GoalActivity";

const blank = (): GoalInput => ({ title: "", reviewOn: null, note: "", status: "ACTIVE" });
export function GoalsWorkspace({
  isMember,
  accountId,
  today,
}: {
  isMember: boolean;
  accountId: string;
  today: string;
}) {
  const [state, setState] = useState<GoalState | null>(null);
  const [trial, setTrial] = useState<SkinGoal[]>([]);
  const [input, setInput] = useState<GoalInput>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState("");
  const [trialWarning, setTrialWarning] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);
  const work = useRef<AbortController | null>(null),
    lock = useRef(false);
  const titleInput = useRef<HTMLInputElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const dirty = input.title.trim() || input.note.trim() || input.reviewOn || editing;
  const validateAccount = useCallback(
    (next: GoalState) => {
      if (next.accountId !== accountId)
        throw new GoalsRequestError(
          "GOAL_ACCOUNT_CHANGED",
          "로그인 계정이 바뀌었어요. 페이지를 새로고침해 주세요.",
        );
      return next;
    },
    [accountId],
  );
  useEffect(() => {
    const controller = new AbortController();
    work.current = controller;
    lock.current = true;
    async function load() {
      setLoading(true);
      setError("");
      setMessage("");
      try {
        try {
          setTrial(readGoalTrial());
        } catch {
          setTrialWarning(
            "현재 탭의 체험 목표를 읽지 못했어요. 계정 데이터와 섞지 않아요. 필요한 내용은 복사한 뒤 체험을 비워 주세요.",
          );
        }
        const next = isMember
          ? validateAccount(await loadGoals(controller.signal))
          : { accountId: "trial", revision: 0, goals: readGoalTrial() };
        if (!controller.signal.aborted) {
          setState(next);
          setBlocked(false);
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setState(null);
          setBlocked(true);
          setError(reason instanceof Error ? reason.message : "목표를 불러오지 못했어요.");
          if (
            reason instanceof GoalsRequestError &&
            ["SESSION_REQUIRED", "GOAL_ACCOUNT_CHANGED"].includes(reason.code)
          ) {
            setInput(blank());
            setEditing(null);
          }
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
  }, [isMember, validateAccount, refresh]);
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
  function resetEditor() {
    setEditing(null);
    setInput(blank());
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function save(goals: SkinGoal[], type: "save" | "import" = "save") {
    if (!state || lock.current || blocked) return;
    if (!goalsSchema.safeParse(goals).success) {
      setError("목표는 최대 3개까지 정할 수 있어요. 입력을 확인해 주세요.");
      return;
    }
    lock.current = true;
    setPending(true);
    setError("");
    setMessage("");
    const controller = new AbortController();
    work.current = controller;
    try {
      let next: GoalState;
      if (isMember)
        next = validateAccount(
          await persistGoals(
            { expectedAccountId: accountId, revision: state.revision, type, goals },
            controller.signal,
          ),
        );
      else {
        writeGoalTrial(goals);
        next = { accountId: "trial", revision: state.revision + 1, goals };
      }
      if (!controller.signal.aborted) {
        setState(next);
        if (!isMember) setTrial(goals);
        resetEditor();
        setMessage(
          isMember
            ? "현재 로그인 계정에 목표를 저장했어요."
            : "현재 탭에만 체험 목표를 보관했어요. 계정에는 저장하지 않았어요.",
        );
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        setError(
          reason instanceof Error ? reason.message : "목표를 저장하지 못했어요. 입력을 유지했어요.",
        );
        setBlocked(
          isMember && !(reason instanceof GoalsRequestError && reason.code === "INVALID_GOALS"),
        );
        if (
          reason instanceof GoalsRequestError &&
          ["SESSION_REQUIRED", "GOAL_ACCOUNT_CHANGED"].includes(reason.code)
        ) {
          setState(null);
          setInput(blank());
          setEditing(null);
          setError(
            "로그인 상태가 바뀌어 이 화면의 입력을 비웠어요. 저장된 목표는 유지돼요. 페이지를 새로고침해 현재 계정을 확인해 주세요.",
          );
        }
      }
    } finally {
      if (!controller.signal.aborted) {
        setPending(false);
        lock.current = false;
      }
    }
  }
  function reload() {
    if (lock.current) return;
    if (
      dirty &&
      !window.confirm(
        "입력 중인 목표는 그대로 두고 저장된 목록만 다시 확인해요. 다른 화면의 변경을 확인한 뒤 내용을 다시 저장할까요?",
      )
    )
      return;
    setRefresh((n) => n + 1);
  }
  function clearTrial() {
    if (
      !window.confirm("현재 탭의 목표 체험만 비울까요? 계정 목표·루틴·피부 기록은 지우지 않아요.")
    )
      return;
    try {
      sessionStorage.removeItem(goalsTrialKey);
      setTrial([]);
      setTrialWarning("");
      if (!isMember) {
        setState({ accountId: "trial", revision: 0, goals: [] });
        setBlocked(false);
        setError("");
        resetEditor();
      }
      setMessage("현재 탭의 목표 체험을 비웠어요.");
    } catch {
      setTrialWarning(
        "브라우저에서 체험 내용을 비우지 못했어요. 공용 기기라면 탭을 닫고 브라우저 사이트 데이터를 확인해 주세요.",
      );
    }
  }
  const goals = state?.goals ?? [];
  return (
    <div className="space-y-6">
      <section
        className="space-y-3 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed"
        aria-labelledby="goals-mode-heading"
      >
        <h2 id="goals-mode-heading" className="font-semibold text-primary-800">
          {isMember ? "로그인 계정에 직접 저장하는 목표" : "로그인 전 · 현재 탭에서만 체험"}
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
              ? "목표 저장을 눌렀을 때만 현재 계정에 저장해요. 체험 내용은 자동으로 옮기지 않아요."
              : "체험 목표는 현재 탭의 브라우저에만 보관하고 계정·서버에는 저장하지 않아요. 탭을 닫으면 사라질 수 있어요. 공용 기기에서는 사용 후 체험을 비워 주세요."}
          </p>
        </details>
        {!isMember && <SocialAuthModal triggerLabel="로그인하고 계정 목표 이용하기" />}
        {isMember && trial.length > 0 && (
          <>
            <p>
              이 탭에 체험 목표 {trial.length}개가 있어요. 계정이 비어 있을 때만 직접 가져올 수
              있어요.
            </p>
            <ul className="list-disc pl-5">
              {trial.map((g) => (
                <li key={g.id}>{g.title}</li>
              ))}
            </ul>
            <button
              type="button"
              className="button-secondary w-full"
              disabled={
                !state || goals.length > 0 || pending || loading || blocked || Boolean(dirty)
              }
              onClick={() => void save(trial, "import")}
            >
              체험 목표를 계정으로 직접 가져오기
            </button>
          </>
        )}
        <button
          type="button"
          className="button-secondary w-full"
          disabled={pending || loading}
          onClick={clearTrial}
        >
          이 탭의 목표 체험 비우기
        </button>
        {trialWarning && <p role="alert">{trialWarning}</p>}
      </section>
      {loading && <p role="status">목표 불러오는 중…</p>}
      {error && (
        <div role="alert" className="space-y-3 rounded-xl border border-neutral-200 p-4 text-sm">
          <p>{error}</p>
          <p>
            입력은 계정이나 체험 저장으로 자동 전환하지 않아요. 필요한 초안은 직접 복사해 두고 다시
            확인해 주세요.
          </p>
        </div>
      )}
      <button
        type="button"
        disabled={loading || pending}
        className="button-secondary w-full"
        onClick={reload}
      >
        {isMember ? "계정 목표 다시 불러오기" : "체험 목표 다시 불러오기"}
      </button>
      <p role="status" aria-atomic="true" className="text-sm">
        {pending
          ? "목표를 저장하고 있어요…"
          : message || "목표 상태는 내가 직접 정해요. 날짜나 기록 유무로 자동 변경하지 않아요."}
      </p>
      <section aria-labelledby="goals-list-heading" className="space-y-4">
        <h2
          ref={heading}
          tabIndex={-1}
          id="goals-list-heading"
          className="scroll-mt-24 text-lg font-semibold"
        >
          내가 정한 관리 습관
        </h2>
        {state && !goals.length && (
          <p className="rounded-xl bg-surface-muted p-4 text-sm">
            아직 정한 목표가 없어요. 지금 바꿔보고 싶은 작은 습관 하나부터 골라도 괜찮아요.
          </p>
        )}
        {state && (
          <p className="text-sm">
            등록한 목표 {goals.length}/3개 · 마무리한 목표도 목록에 남아 있는 동안 포함해요.
          </p>
        )}
        <ul aria-label="내 관리 목표" className="space-y-4">
          {goals.map((goal) => (
            <li key={goal.id}>
              <article
                aria-label={goal.title}
                className="space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm leading-relaxed"
              >
                <h3 className="font-semibold">{goal.title}</h3>
                <p>상태 · {goalStatuses[goal.status]}</p>
                <p>돌아볼 날짜 · {goal.reviewOn ?? "아직 정하지 않음"}</p>
                <p className="whitespace-pre-wrap">{goal.note || "메모 없음"}</p>
                <button
                  type="button"
                  className="button-secondary w-full"
                  disabled={loading || pending || blocked}
                  onClick={() => {
                    if (dirty && !window.confirm("입력 중인 초안을 바꾸고 이 목표를 수정할까요?"))
                      return;
                    setEditing(goal.id);
                    setInput({
                      title: goal.title,
                      reviewOn: goal.reviewOn,
                      note: goal.note,
                      status: goal.status,
                    });
                    requestAnimationFrame(() => titleInput.current?.focus());
                  }}
                >
                  이 목표 수정
                </button>
                <button
                  type="button"
                  className="button-secondary w-full"
                  disabled={loading || pending || blocked || Boolean(dirty)}
                  onClick={() => {
                    if (
                      window.confirm("이 목표만 목록에서 지울까요? 루틴·사진·메모 기록은 유지해요.")
                    )
                      void save(goals.filter((g) => g.id !== goal.id));
                  }}
                >
                  이 목표 삭제
                </button>
              </article>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="goal-edit-heading" className="space-y-3">
        <h2 id="goal-edit-heading" className="text-lg font-semibold">
          {editing ? "목표 내용 돌아보기·수정" : "작은 목표 정하기"}
        </h2>
        <p className="text-sm leading-relaxed">
          예시를 누르면 목표 이름에만 채워져요. 저장은 직접 눌러 주세요. 돌아볼 날짜는 성공 기한이
          아니며, 지나도 실패나 완료로 바뀌지 않아요.
        </p>
        <div className="grid gap-2" role="group" aria-label="관리 습관 예시">
          {goalExamples.map((text) => (
            <button
              type="button"
              key={text}
              className="button-secondary w-full text-left"
              disabled={pending || loading || (!editing && goals.length >= 3)}
              onClick={() => {
                setInput({ ...input, title: text });
                titleInput.current?.focus();
              }}
            >
              {text}
            </button>
          ))}
        </div>
        <form
          aria-label="관리 목표 편집"
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = goalInputSchema.safeParse(input);
            if (!parsed.success) {
              setError("목표 이름·날짜·메모를 확인해 주세요.");
              return;
            }
            if (editing && !goals.some((g) => g.id === editing)) {
              setError(
                "수정하던 목표를 목록에서 찾지 못했어요. 초안을 복사한 뒤 다른 목표를 선택해 주세요.",
              );
              return;
            }
            void save(
              editing
                ? goals.map((g) => (g.id === editing ? { ...g, ...parsed.data } : g))
                : [...goals, { ...parsed.data, id: crypto.randomUUID() }],
            );
          }}
        >
          <label className="block space-y-2 text-sm font-semibold">
            목표 이름 (필수)
            <input
              ref={titleInput}
              value={input.title}
              maxLength={100}
              required
              disabled={pending || loading}
              onChange={(e) => setInput({ ...input, title: e.target.value })}
              className="min-h-12 w-full rounded-xl border border-neutral-300 bg-surface p-3"
            />
          </label>
          <label className="block space-y-2 text-sm font-semibold">
            돌아볼 날짜 (선택)
            <input
              type="date"
              min="1900-01-01"
              value={input.reviewOn ?? ""}
              disabled={pending || loading}
              onChange={(e) => setInput({ ...input, reviewOn: e.target.value || null })}
              className="block min-h-12 w-full min-w-0 max-w-full rounded-xl border border-neutral-300 bg-surface p-3"
            />
          </label>
          <label className="block space-y-2 text-sm font-semibold">
            간단한 메모 (선택)
            <textarea
              value={input.note}
              maxLength={300}
              rows={3}
              disabled={pending || loading}
              onChange={(e) => setInput({ ...input, note: e.target.value })}
              className="min-h-24 w-full rounded-xl border border-neutral-300 bg-surface p-3"
            />
          </label>
          <label className="block space-y-2 text-sm font-semibold">
            목표 상태
            <select
              value={input.status}
              disabled={pending || loading}
              onChange={(e) => {
                const status = goalInputSchema.shape.status.parse(e.target.value);
                setInput({ ...input, status });
              }}
              className="min-h-12 w-full rounded-xl border border-neutral-300 bg-surface p-3"
            >
              {Object.entries(goalStatuses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={!state || pending || loading || blocked || (!editing && goals.length >= 3)}
            className="button-primary w-full"
          >
            {pending ? "저장 중…" : editing ? "목표 수정 저장" : "목표 저장"}
          </button>
          {(dirty || editing) && (
            <button
              type="button"
              disabled={pending}
              className="button-secondary w-full"
              onClick={() => {
                if (window.confirm("입력 중인 초안만 비울까요? 저장한 목표는 유지해요."))
                  resetEditor();
              }}
            >
              입력 취소
            </button>
          )}
        </form>
      </section>
      <GoalActivity isMember={isMember} accountId={accountId} today={today} />
    </div>
  );
}
