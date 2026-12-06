"use client";
import { useEffect, useState } from "react";
import { useAppUserSession } from "@/components/session/SessionProvider";
import { csatEligibilitySchema } from "@/lib/diagnostic/csat-types";
import { CsatSurveyModal } from "./CsatSurveyModal";

export function CsatSurveyGate() {
  const session = useAppUserSession();
  return session.isAuthenticated && session.userId ? <MemberSurvey key={session.userId} /> : null;
}
function MemberSurvey() {
  const [reportId, setReportId] = useState<string | null>(null);
  const [error, setError] = useState(false),
    [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function check() {
      try {
        const r = await fetch("/api/v1/diagnostics/csat/eligibility", {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (!r.ok) throw new Error("CSAT read failed");
        const result: unknown = await r.json();
        if (
          !result ||
          typeof result !== "object" ||
          !("success" in result) ||
          result.success !== true ||
          !("data" in result)
        )
          throw new Error("Invalid CSAT response");
        const data = csatEligibilitySchema.parse(result.data);
        if (!active) return;
        setError(false);
        clearTimeout(timer);
        if (!data.isEligible) {
          setReportId(null);
          return;
        }
        const id = data.firstReportId;
        function open() {
          if (!active) return;
          if (document.visibilityState !== "visible" || document.querySelector("dialog[open]")) {
            timer = setTimeout(open, 1000);
            return;
          }
          setReportId(id);
        }
        timer = setTimeout(open, 1500);
      } catch {
        if (active) {
          setError(true);
          setReportId(null);
        }
      }
    }
    void check();
    const channel =
      typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("miruvia-csat") : null;
    if (channel)
      channel.onmessage = () => {
        setReportId(null);
        void check();
      };
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      channel?.close();
    };
  }, [revision]);
  function finish(text: string) {
    setReportId(null);
    setMessage(text);
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel("miruvia-csat");
      channel.postMessage("changed");
      channel.close();
    }
  }
  return (
    <>
      {error && (
        <div role="status" className="space-y-2 text-sm text-neutral-600">
          <p>만족도 설문을 불러오지 못했어요. 나머지 기능은 계속 이용할 수 있어요.</p>
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              setError(false);
              setRevision((value) => value + 1);
            }}
          >
            설문 다시 확인
          </button>
        </div>
      )}
      <p role="status" className={message ? "text-sm text-primary-800" : "sr-only"}>
        {message}
      </p>
      {reportId && <CsatSurveyModal firstReportId={reportId} finish={finish} />}
    </>
  );
}
