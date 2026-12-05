"use client";
import { useState } from "react";
import { BaumannQuestionnaire } from "./BaumannQuestionnaire";
export function SurveyEntry() {
  const [started, setStarted] = useState(false);
  return (
    <div className="mt-6">
      {started ? (
        <BaumannQuestionnaire />
      ) : (
        <section className="space-y-3 rounded-2xl border border-neutral-200 bg-surface p-5">
          <h2 className="text-lg font-semibold text-neutral-900">사진 없이 12문항으로 시작해요</h2>
          <p className="text-sm leading-relaxed text-neutral-600">
            사진은 전송하지 않아요. 답변은 문진을 완료할 때 저장돼요.
          </p>
          <button type="button" className="button-primary w-full" onClick={() => setStarted(true)}>
            문진 먼저 시작하기
          </button>
        </section>
      )}
    </div>
  );
}
