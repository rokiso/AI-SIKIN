import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/ui/PageHeading";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { concernConsultation } from "@/lib/guide/concerns";
import {
  cleansingCheckedOn,
  cleansingSources,
  cleansingTypes,
  cleansingSituations,
  type CleansingSourceId,
} from "@/lib/guide/cleansing";
export const metadata: Metadata = {
  title: "세안·클렌징 가이드",
  description:
    "메이크업·차단제·운동 상황과 제품 사용법을 살펴보고 과한 세안 없이 기본 관리를 알아봐요.",
};
function References({ ids }: { ids: readonly CleansingSourceId[] }) {
  return (
    <div role="group" aria-label="이 설명의 근거" className="flex flex-wrap gap-2">
      {ids.map((id) => (
        <a
          key={id}
          href={`#cleansing-source-${id}`}
          className="inline-flex min-h-11 min-w-11 items-center rounded-lg px-2 text-xs font-semibold text-primary-800 underline underline-offset-4"
        >
          {cleansingSources[id].organization} ·{" "}
          {id === "face"
            ? "세안"
            : id === "workout"
              ? "운동"
              : id === "exfoliation"
                ? "각질 관리"
                : "차단제"}{" "}
          근거
        </a>
      ))}
    </div>
  );
}
export default function CleansingPage() {
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="세안·클렌징 가이드"
        title="더 세게 씻기 전에, 사용법부터"
        description="메이크업·차단제·땀과 지금 쓰는 제품을 살펴봐요. 모든 사람에게 이중 세안이나 같은 세안 횟수가 필요한 것은 아니에요."
      />
      <nav aria-label="세안 가이드 목차" className="flex flex-wrap gap-2">
        {[
          ["cleansing-types", "클렌저 구분"],
          ["cleansing-situations", "상황별 살펴보기"],
          ["cleansing-habits", "습관 점검"],
          ["cleansing-sources", "출처 확인"],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="button-secondary">
            {label}
          </a>
        ))}
      </nav>
      <section
        aria-labelledby="cleansing-scope-heading"
        className="space-y-2 rounded-2xl border border-primary-200 bg-primary-50 p-4 text-sm leading-relaxed"
      >
        <h2 id="cleansing-scope-heading" className="font-semibold text-primary-800">
          제품을 더 사기 전에, 지금 쓰는 방법부터
        </h2>
        <p>
          필요한 세정은 사용한 제품과 활동 상황에 따라 달라질 수 있어요. ‘모두 하루 몇 번’, ‘몇 분
          동안’, ‘몇 도의 물’처럼 개인별 숫자를 이 페이지에서 만들어 정하지 않아요.
        </p>
        <p>
          제품에 적힌 사용량·사용 방법·주의사항을 읽고, 세안 후 느낀 당김·따가움도 함께 살펴봐요.
          느낌만으로 피부 질환이나 특정 제품이 원인이라고 판단하지 않아요.
        </p>
      </section>
      <section
        id="cleansing-types"
        tabIndex={-1}
        aria-labelledby="cleansing-types-heading"
        className="scroll-mt-24 space-y-4"
      >
        <h2 id="cleansing-types-heading" className="text-lg font-semibold">
          이름보다 용도와 사용 방식으로 구분해요
        </h2>
        <p className="text-sm leading-relaxed text-neutral-600">
          제형 이름만으로 세정력이나 추가 세안의 필요성을 비교하지 않아요. 확인 가능한 용도와 실제
          사용법을 기준으로 아래처럼 살펴봐요.
        </p>
        <dl className="space-y-4">
          {cleansingTypes.map((type) => (
            <div
              key={type.id}
              className="space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm leading-relaxed"
            >
              <dt className="font-semibold">{type.title}</dt>
              <dd className="space-y-3">
                <p>{type.description}</p>
                <p>{type.check}</p>
                <References ids={type.sources} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section
        id="cleansing-situations"
        tabIndex={-1}
        aria-labelledby="cleansing-situations-heading"
        className="scroll-mt-24 space-y-3"
      >
        <h2 id="cleansing-situations-heading" className="text-lg font-semibold">
          오늘 세안 전에 살펴볼 상황
        </h2>
        <p className="text-sm leading-relaxed text-neutral-600">
          상황을 눌러 펼쳐보세요. 여러 상황이 겹쳐도 자동으로 세안 단계를 늘리지 않아요.
        </p>
        {cleansingSituations.map((situation) => (
          <details key={situation.id} className="rounded-2xl border border-neutral-200 p-4">
            <summary className="min-h-12 cursor-pointer text-sm font-semibold">
              {situation.title}
            </summary>
            <div className="mt-3 space-y-3 text-sm leading-relaxed">
              <ul className="list-disc space-y-3 pl-5">
                {situation.points.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
              <References ids={situation.sources} />
            </div>
          </details>
        ))}
      </section>
      <section
        id="cleansing-habits"
        tabIndex={-1}
        aria-labelledby="cleansing-habits-heading"
        className="scroll-mt-24 space-y-4"
      >
        <h2 id="cleansing-habits-heading" className="text-lg font-semibold">
          과한 관리를 겹치고 있지는 않나요?
        </h2>
        <ul className="list-disc space-y-3 pl-5 text-sm leading-relaxed">
          <li>손끝으로 부드럽게 씻고, 세게 문지르거나 도구로 반복해서 마찰을 주지 않아요.</li>
          <li>
            미지근한 물로 헹구고 부드러운 수건으로 가볍게 눌러 말려요. 정확한 물 온도나 세안 시간을
            임의로 정하지 않아요.
          </li>
          <li>
            이미 여러 번 세안했는데 스크럽·각질 제거 제품·닦는 도구까지 겹치고 있지는 않은지
            돌아봐요. 각질 제거는 모두에게 필수인 관리가 아니에요.
          </li>
          <li>
            씻은 뒤 당기거나 따갑다면 새 제품을 더하기 전에 제품 사용법·세안 방식·횟수를 살펴봐요.
            건조할 때는 기존에 잘 맞는 보습 관리도 함께 확인해요.
          </li>
        </ul>
        <References ids={["face", "exfoliation"]} />
      </section>
      <aside
        aria-labelledby="cleansing-consult-heading"
        className="space-y-2 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed"
      >
        <h2 id="cleansing-consult-heading" className="font-semibold">
          심하거나 계속 불편하다면
        </h2>
        <p>{concernConsultation}</p>
        <Link href="/consultation" className="button-secondary w-full">
          피부 상담 준비 노트
        </Link>
      </aside>
      <section
        id="cleansing-sources"
        tabIndex={-1}
        aria-labelledby="cleansing-sources-heading"
        className="scroll-mt-24 space-y-4 border-t border-neutral-200 pt-5"
      >
        <h2 id="cleansing-sources-heading" className="text-lg font-semibold">
          공개 자료와 확인일
        </h2>
        <p className="text-sm leading-relaxed">
          기관의 일반 관리 안내를 개인별 처방으로 바꾸지 않고 정리했어요. 원문의 대상과 맥락을 함께
          확인해 주세요.
        </p>
        <ul className="space-y-4">
          {Object.entries(cleansingSources).map(([id, source]) => (
            <li
              key={id}
              id={`cleansing-source-${id}`}
              tabIndex={-1}
              className="scroll-mt-24 space-y-3 rounded-xl border border-neutral-200 p-4 text-sm leading-relaxed"
            >
              <h3 className="font-semibold">{source.organization}</h3>
              <p>{source.title}</p>
              <p className="text-xs text-neutral-600">{source.scope}</p>
              <p>
                확인일: <time dateTime={cleansingCheckedOn}>2026년 12월 2일</time>
              </p>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="button-secondary w-full"
              >
                {source.title} 원문 · 새 창
              </a>
            </li>
          ))}
        </ul>
      </section>
      <nav aria-label="세안 가이드 다음 단계" className="grid gap-3">
        <Link href="/routine#routine-cleansers-heading" className="button-primary w-full">
          루틴에 등록한 내 클렌저 목록
        </Link>
        <Link href="/catalog/products/guide" className="button-secondary w-full">
          스킨케어 입문 가이드
        </Link>
        <Link href="/catalog/products/concerns" className="button-secondary w-full">
          피부 고민별 관리 가이드
        </Link>
      </nav>
      <MedicalDisclaimerNotice compact variant="cosmetic" />
    </div>
  );
}
