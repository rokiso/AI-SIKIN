"use client";
import { useEffect, useRef, useState } from "react";
import {
  consumerGuides,
  disputeAgencies,
  sellerChannels,
  type ConsumerGuideTab,
} from "@/lib/constants/consumerProtection";
import { ChecklistClipboardButton } from "@/components/catalog/ChecklistClipboardButton";
const tabs: ConsumerGuideTab[] = ["cosmetics", "procedures"];
export function ConsumerProtectionClientView({ initialTab }: { initialTab: ConsumerGuideTab }) {
  const [tab, setTab] = useState(initialTab);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    const restore = () =>
      setTab(
        new URL(window.location.href).searchParams.get("tab") === "procedures"
          ? "procedures"
          : "cosmetics",
      );
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  function select(value: ConsumerGuideTab) {
    setTab(value);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", value);
    window.history.replaceState(null, "", url.pathname + url.search);
  }
  const guide = consumerGuides[tab];
  const text = [
    "미루비아 · " + guide.label + " 증빙 체크리스트",
    ...guide.checklist.map((item) => "□ " + item),
    "접수 요건과 필요한 서류는 판매처·기관의 최신 안내를 확인하세요. 이 목록만으로 환불·보상이 보장되지는 않습니다.",
  ].join("\n");
  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="소비자 도움말 종류" className="grid grid-cols-2 gap-2">
        {tabs.map((value, index) => (
          <button
            key={value}
            ref={(node) => {
              buttons.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`consumer-tab-${value}`}
            aria-controls="consumer-guide-panel"
            aria-selected={tab === value}
            tabIndex={tab === value ? 0 : -1}
            onClick={() => select(value)}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : index === 0 ? 1 : 0;
              select(tabs[next]);
              buttons.current[next]?.focus();
            }}
            className={tab === value ? "button-primary" : "button-secondary"}
          >
            {consumerGuides[value].label}
          </button>
        ))}
      </div>
      <section
        id="consumer-guide-panel"
        role="tabpanel"
        aria-labelledby={`consumer-tab-${tab}`}
        className="space-y-5"
      >
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">{guide.title}</h2>
          <p className="text-sm leading-relaxed text-neutral-600">{guide.introduction}</p>
        </div>
        <ol className="space-y-5">
          {guide.steps.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-50 text-sm font-semibold text-primary-800"
              >
                {index + 1}
              </span>
              <div className="min-w-0 space-y-2">
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-sm leading-relaxed text-neutral-600">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
        {tab === "cosmetics" && (
          <details className="rounded-2xl bg-surface-muted p-4">
            <summary className="disclosure-heading">
              판매처별로 무엇을 확인하나요?<span aria-hidden="true">⌄</span>
            </summary>
            <div className="space-y-4 pt-4">
              {sellerChannels.map((seller) => (
                <section key={seller.name} className="space-y-2">
                  <h3 className="text-sm font-semibold">{seller.name}</h3>
                  <p className="text-sm leading-relaxed text-neutral-600">{seller.text}</p>
                </section>
              ))}
              <p className="text-sm leading-relaxed text-neutral-600">
                잔여량 2/3·구매 후 20~30일 같은 조건을 모든 판매처의 공통 기준으로 적용하지 않아요.
                필요한 진단서·소견서, 접수 기한, 실제 보상 범위를 해당 구매처에 먼저 확인하세요.
                제품 사용 뒤 증상이 생겼다는 사실만으로 환불·치료비 보상이 확정되지는 않아요.
              </p>
            </div>
          </details>
        )}
        <details className="rounded-2xl bg-surface-muted p-4">
          <summary className="disclosure-heading">
            준비할 증빙 목록<span aria-hidden="true">⌄</span>
          </summary>
          <ul className="list-disc space-y-2 pb-2 pl-5 pt-4 text-sm leading-relaxed text-neutral-700">
            {guide.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </details>
        <ChecklistClipboardButton
          key={tab}
          questions={[...guide.checklist]}
          copyText={text}
          variant="evidence"
        />
      </section>
      <section
        aria-labelledby="consumer-agencies"
        className="space-y-4 border-t border-neutral-100 pt-5"
      >
        <h2 id="consumer-agencies" className="text-lg font-semibold">
          공식 상담·신청 경로
        </h2>
        <p className="text-sm leading-relaxed text-neutral-600">
          기관의 공식 안내에서 현재 접수 대상·기한·필요 서류를 확인하세요. 이 페이지는 신청을
          접수하거나 서류를 전송하지 않아요.
        </p>
        {disputeAgencies
          .filter((agency) => tab === "procedures" || agency.phone !== "1670-2545")
          .map((agency) => (
            <section
              key={agency.name}
              className="space-y-2 rounded-2xl border border-neutral-200 p-4"
            >
              <h3 className="font-semibold">{agency.name}</h3>
              <p className="text-sm leading-relaxed text-neutral-600">{agency.description}</p>
              <a
                href={`tel:${agency.phone}`}
                className="menu-row"
                aria-label={`${agency.name} 전화 ${agency.phone}${agency.phone === "1372" ? " 소비자상담" : ""}`}
              >
                전화 {agency.phone}
                {agency.phone === "1372" && " 소비자상담"}
                <span aria-hidden="true">↗</span>
              </a>
              <a
                href={agency.url}
                target="_blank"
                rel="noopener noreferrer"
                className="button-secondary w-full"
              >
                {agency.action}
                <span className="sr-only"> (새 창)</span>
              </a>
            </section>
          ))}
      </section>
    </div>
  );
}
