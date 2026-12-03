"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { readTrial } from "@/lib/routine/client";
import { loadGoalActivity } from "@/lib/goals/client";
import type { GoalActivity as Activity } from "@/lib/goals/types";

export function GoalActivity({
  isMember,
  accountId,
  today,
}: {
  isMember: boolean;
  accountId: string;
  today: string;
}) {
  const [data, setData] = useState<Activity | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setData(null);
      setError("");
      try {
        if (isMember) {
          const next = await loadGoalActivity(controller.signal);
          if (next.accountId !== accountId)
            throw Error("로그인 계정이 바뀌었어요. 페이지를 새로고침해 주세요.");
          if (!controller.signal.aborted) setData(next);
        } else {
          const trial = readTrial();
          if (!controller.signal.aborted)
            setData({
              accountId: "trial",
              today: trial?.today ?? today,
              morningChecked: Boolean(trial?.day.amUsed.some((id) => trial.plan.am.includes(id))),
              eveningChecked: Boolean(trial?.day.pmUsed.some((id) => trial.plan.pm.includes(id))),
              snapshotRecorded: false,
            });
        }
      } catch (reason) {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "기존 기록을 확인하지 못했어요.");
      }
    }
    void load();
    return () => controller.abort();
  }, [isMember, accountId, today, refresh]);
  return (
    <section
      aria-labelledby="goal-activity-heading"
      className="space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm leading-relaxed"
    >
      <h2 id="goal-activity-heading" className="text-lg font-semibold">
        기존 기록을 참고하고 싶다면
      </h2>
      <p>
        기록 없음은 실천하지 않았거나 목표에 실패했다는 뜻이 아니에요. 아래 기록으로 목표 상태나
        피부·제품 효과를 자동 평가하지 않아요.
      </p>
      {error ? (
        <p role="alert">{error} 목표 입력은 유지해요.</p>
      ) : !data ? (
        <p role="status">기존 기록 확인 중…</p>
      ) : (
        <>
          <p>
            {data.today} · {isMember ? "계정에 남긴 기록" : "현재 탭의 루틴 체험 기록"}
          </p>
          <dl className="space-y-2">
            <div>
              <dt className="font-semibold">아침 사용 체크</dt>
              <dd>{data.morningChecked ? "기록 있음" : "기록 없음"}</dd>
            </div>
            <div>
              <dt className="font-semibold">저녁 사용 체크</dt>
              <dd>{data.eveningChecked ? "기록 있음" : "기록 없음"}</dd>
            </div>
            <div>
              <dt className="font-semibold">오늘 피부 사진</dt>
              <dd>
                {isMember
                  ? data.snapshotRecorded
                    ? "기록 있음"
                    : "기록 없음"
                  : "계정 사진은 로그인 후 확인해요"}
              </dd>
            </div>
          </dl>
        </>
      )}
      <button
        type="button"
        className="button-secondary w-full"
        disabled={!data && !error}
        onClick={() => setRefresh((n) => n + 1)}
      >
        기존 기록 다시 확인
      </button>
      <nav aria-label="목표와 함께 볼 기존 기록" className="grid gap-3">
        <Link className="button-secondary w-full" href="/routine">
          내 루틴의 사용 체크
        </Link>
        <Link className="button-secondary w-full" href="/snapshot/review">
          내 피부 기록 돌아보기
        </Link>
        <Link className="button-secondary w-full" href="/snapshot">
          피부 기록 화면
        </Link>
      </nav>
    </section>
  );
}
