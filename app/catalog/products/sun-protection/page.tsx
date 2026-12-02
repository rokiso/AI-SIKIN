import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/ui/PageHeading";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import {
  sunGuideCheckedOn,
  sunGuideSources,
  sunGuideLabels,
  sunGuideSituations,
  type SunSourceId,
} from "@/lib/guide/sun-protection";
export const metadata: Metadata = {
  title: "자외선 차단 가이드",
  description:
    "SPF·PA·내수성 표시와 실제 제품 사용법을 읽고, 실내·외출·운동 상황에서 살펴볼 점을 알아봐요.",
};
function References({ ids }: { ids: readonly SunSourceId[] }) {
  return (
    <div role="group" aria-label="이 설명의 근거" className="flex flex-wrap gap-2">
      {ids.map((id) => (
        <a
          key={id}
          href={`#sun-source-${id}`}
          className="inline-flex min-h-11 min-w-11 items-center rounded-lg px-2 text-xs font-semibold text-primary-800 underline underline-offset-4"
        >
          {sunGuideSources[id].organization} 근거
        </a>
      ))}
    </div>
  );
}
export default function SunProtectionPage() {
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="자외선 차단 가이드"
        title="높은 숫자보다, 표시와 사용법을 함께"
        description="SPF·PA·내수성의 뜻을 알고, 내 제품의 사용법과 생활 속 노출 상황을 차근차근 살펴봐요."
      />
      <nav aria-label="자외선 차단 가이드 목차" className="flex flex-wrap gap-2">
        {[
          ["sun-labels", "표시 읽기"],
          ["sun-directions", "사용법 확인"],
          ["sun-situations", "상황별 살펴보기"],
          ["sun-sources", "출처 확인"],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="button-secondary">
            {label}
          </a>
        ))}
      </nav>
      <section
        aria-labelledby="sun-scope-heading"
        className="space-y-2 rounded-2xl border border-primary-200 bg-primary-50 p-4 text-sm leading-relaxed"
      >
        <h2 id="sun-scope-heading" className="font-semibold text-primary-800">
          표시·사용법·내 사용감을 같이 봐요
        </h2>
        <p>
          높은 수치는 시험에서의 보호 수준을 보여주지만, 높은 숫자나 비싼 가격만으로 모든 사람에게
          더 좋은 제품이라고 정하지 않아요. 실제 제품 표시와 사용법, 발림성·끈적임 등 개인 사용감을
          함께 살펴봐요.
        </p>
        <p>
          차단제만으로 완벽하게 보호되지는 않아요. 이 가이드는 실시간 자외선 수치를 제공하거나
          위치·피부 상태로 개인별 필요한 양과 보호 시간을 계산하지 않아요.
        </p>
      </section>
      <section
        id="sun-labels"
        tabIndex={-1}
        aria-labelledby="sun-labels-heading"
        className="scroll-mt-24 space-y-4"
      >
        <h2 id="sun-labels-heading" className="text-lg font-semibold">
          포장에 적힌 세 가지 표시
        </h2>
        <dl className="space-y-4">
          {sunGuideLabels.map((label) => (
            <div
              key={label.id}
              id={`sun-label-${label.id}`}
              className="space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm leading-relaxed"
            >
              <dt className="font-semibold">{label.title}</dt>
              <dd className="space-y-3">
                <p>{label.summary}</p>
                {label.paragraphs.map((text) => (
                  <p key={text}>{text}</p>
                ))}
                <References ids={label.sources} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section
        id="sun-directions"
        tabIndex={-1}
        aria-labelledby="sun-directions-heading"
        className="scroll-mt-24 space-y-4"
      >
        <h2 id="sun-directions-heading" className="text-lg font-semibold">
          내 제품의 사용법은 이렇게 확인해요
        </h2>
        <ol className="space-y-3 text-sm leading-relaxed">
          <li className="space-y-2 rounded-xl bg-surface-muted p-4">
            <h3 className="font-semibold">1. 앞면의 표시부터</h3>
            <p>
              SPF·PA나 해당 국가의 UVA 보호 표시, 내수성 표시를 찾아봐요. 국내 제품은 ‘기능성화장품’
              표시도 확인해요.
            </p>
          </li>
          <li className="space-y-2 rounded-xl bg-surface-muted p-4">
            <h3 className="font-semibold">2. 뒷면·동봉 설명서의 ‘사용방법’</h3>
            <p>
              사용량, 바르는 부위, 햇빛에 나가기 전 바르는 시점, 제형별 주의사항을 읽어봐요. 양이
              너무 적거나 노출 부위를 빠뜨리면 표시된 효과를 얻기 어려울 수 있어요. 양이 모호하면
              제조·판매처의 안내를 확인해요.
            </p>
            <p>
              제품과 바르는 부위가 다르므로 여기서 개인별 g·mL나 손가락 개수를 계산하지 않아요.
              분사형 제품은 얼굴에 직접 뿌리지 말라는 등의 해당 제품 주의사항도 확인해요.
            </p>
          </li>
          <li className="space-y-2 rounded-xl bg-surface-muted p-4">
            <h3 className="font-semibold">3. ‘덧바르기’와 물·땀 관련 안내</h3>
            <p>
              미국피부과학회는 야외에서 약 2시간마다, 수영하거나 땀을 흘린 뒤에는 제품 안내에 따라
              덧바르도록 안내해요. 높은 SPF나 내수성 표시만으로 이 과정을 생략하지 않아요.
            </p>
            <p>
              이는 모든 실내 상황의 개인별 타이머나 보호 보장이 아니에요. 실제 제품의 사용법과 활동
              상황을 함께 확인해요.
            </p>
          </li>
        </ol>
        <References ids={["mfds", "aad", "fda"]} />
      </section>
      <section
        id="sun-situations"
        tabIndex={-1}
        aria-labelledby="sun-situations-heading"
        className="scroll-mt-24 space-y-3"
      >
        <h2 id="sun-situations-heading" className="text-lg font-semibold">
          오늘의 상황에서 살펴볼 점
        </h2>
        <p className="text-sm leading-relaxed text-neutral-600">
          상황을 눌러 펼쳐보세요. 한 가지 상황으로 제품의 적합성이나 필요한 차단량을 자동 판단하지
          않아요.
        </p>
        {sunGuideSituations.map((situation) => (
          <details key={situation.id} className="rounded-2xl border border-neutral-200 p-4">
            <summary className="min-h-12 cursor-pointer text-sm font-semibold">
              {situation.title}
            </summary>
            <div className="mt-3 space-y-3 text-sm leading-relaxed">
              <p>{situation.intro}</p>
              <ul className="list-disc space-y-3 pl-5">
                {situation.checks.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
              <References ids={situation.sources} />
            </div>
          </details>
        ))}
      </section>
      <aside
        aria-labelledby="sun-combined-heading"
        className="space-y-2 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed"
      >
        <h2 id="sun-combined-heading" className="font-semibold">
          모자·그늘도 함께, 제품 상태도 확인
        </h2>
        <p>
          그늘을 찾고 챙이 넓은 모자·옷으로 노출을 줄이는 방법을 함께 활용해요. 사용기한과 보관
          지침도 읽고, 사용 중 알레르기나 피부 자극 등 이상 반응이 있으면 사용을 중지하고 전문의와
          상담해요.
        </p>
        <References ids={["mfds", "aad"]} />
      </aside>
      <section
        id="sun-sources"
        tabIndex={-1}
        aria-labelledby="sun-sources-heading"
        className="scroll-mt-24 space-y-4 border-t border-neutral-200 pt-5"
      >
        <h2 id="sun-sources-heading" className="text-lg font-semibold">
          공개 자료와 확인일
        </h2>
        <p className="text-sm leading-relaxed">
          국내 표시 설명은 식약처 자료를 기준으로 정리했어요. 미국 자료는 해당 기관의 일반 안내와
          미국 표시 설명으로 구분하며, 국가 간 등급을 같은 값으로 환산하지 않아요.
        </p>
        <ul className="space-y-4">
          {Object.entries(sunGuideSources).map(([id, source]) => (
            <li
              key={id}
              id={`sun-source-${id}`}
              tabIndex={-1}
              className="scroll-mt-24 space-y-3 rounded-xl border border-neutral-200 p-4 text-sm leading-relaxed"
            >
              <h3 className="font-semibold">{source.organization}</h3>
              <p>{source.title}</p>
              <p className="text-xs text-neutral-600">{source.scope}</p>
              <p>
                확인일: <time dateTime={sunGuideCheckedOn}>2026년 12월 2일</time>
              </p>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="button-secondary w-full"
              >
                {source.organization} 원문 보기 · 새 창
              </a>
              {source.documentUrl && (
                <a
                  href={source.documentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button-secondary w-full"
                >
                  식약처 첨부 PDF 보기 · 새 창
                </a>
              )}
            </li>
          ))}
        </ul>
      </section>
      <nav aria-label="자외선 차단 가이드 다음 단계" className="grid gap-3">
        <Link href="/catalog/products/factcheck" className="button-secondary w-full">
          스킨케어 정보 팩트체크
        </Link>
        <Link href="/catalog/products" className="button-secondary w-full">
          화장품 목록으로 돌아가기
        </Link>
        <Link href="/catalog/products/guide" className="button-secondary w-full">
          스킨케어 입문 가이드
        </Link>
        <Link href="/" className="button-secondary w-full">
          홈으로 돌아가기
        </Link>
      </nav>
      <MedicalDisclaimerNotice compact variant="cosmetic" />
    </div>
  );
}
