import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/ui/PageHeading";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { concernConsultation } from "@/lib/guide/concerns";
import {
  factcheckCheckedOn,
  factcheckSources,
  factcheckSections,
  skincareClaims,
} from "@/lib/guide/factcheck";

export const metadata: Metadata = {
  title: "스킨케어 정보 팩트체크",
  description: "천연·따가움·가격과 함량·필수 단계에 대한 주장을 근거와 조건으로 살펴봐요.",
};

export default function FactcheckPage() {
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="스킨케어 정보 팩트체크"
        title="한마디로 믿기 전에, 조건부터"
        description="익숙한 주장도 근거의 범위와 내 제품의 표시를 함께 살펴봐요. 특정 브랜드나 영상 제작자를 평가하는 페이지는 아니에요."
      />
      <nav aria-label="팩트체크 목차" className="flex flex-wrap gap-2">
        {skincareClaims.map((claim) => (
          <a key={claim.id} href={`#factcheck-${claim.id}`} className="button-secondary">
            {claim.shortTitle}
          </a>
        ))}
        <a href="#factcheck-sources" className="button-secondary">
          출처 확인
        </a>
      </nav>
      <section
        aria-labelledby="factcheck-scope-heading"
        className="space-y-2 rounded-2xl border border-primary-200 bg-primary-50 p-4 text-sm leading-relaxed"
      >
        <h2 id="factcheck-scope-heading" className="font-semibold text-primary-800">
          참·거짓 한 칸으로 끝내지 않아요
        </h2>
        <p>
          공개 자료에서 확인된 설명과 일반화하기 어려운 부분을 나눴어요. 근거가 부족하다는 말은 반대
          주장이 입증됐다는 뜻이 아니에요.
        </p>
        <p>
          성분 하나나 느낌만으로 제품 전체의 효과·안전성을 판정하지 않아요. 함량·제형·사용 방법과
          개인 반응에 따라 달라질 수 있어요.
        </p>
      </section>
      <section aria-labelledby="factcheck-claims-heading" className="space-y-4">
        <h2 id="factcheck-claims-heading" className="text-lg font-semibold">
          주장별로 근거와 조건 살펴보기
        </h2>
        <p className="text-sm leading-relaxed text-neutral-600">
          주장을 눌러 네 가지 확인 항목을 펼쳐보세요. 여러 항목을 함께 열어볼 수 있어요.
        </p>
        {skincareClaims.map((claim) => (
          <details
            key={claim.id}
            id={`factcheck-${claim.id}`}
            tabIndex={-1}
            className="scroll-mt-24 rounded-2xl border border-neutral-200 p-4"
          >
            <summary className="min-h-12 cursor-pointer text-sm font-semibold leading-relaxed">
              {claim.title}
            </summary>
            <div className="mt-3 space-y-4 text-sm leading-relaxed">
              <p className="rounded-xl bg-surface-muted p-3">
                <strong>근거 해석 · </strong>
                {claim.interpretation}
              </p>
              <dl className="space-y-4">
                {factcheckSections.map(([key, label]) => (
                  <div key={key} className="space-y-2">
                    <dt className="font-semibold">{label}</dt>
                    <dd className="space-y-2">
                      {claim.content[key].map((text) => (
                        <p key={text}>{text}</p>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
              <div role="group" aria-label="이 주장의 근거" className="grid gap-2">
                {claim.sources.map((id) => (
                  <a
                    key={id}
                    href={`#factcheck-source-${id}`}
                    className="inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-semibold text-primary-800 underline underline-offset-4"
                  >
                    근거 · {factcheckSources[id].title}
                  </a>
                ))}
              </div>
            </div>
          </details>
        ))}
      </section>
      <aside
        aria-labelledby="factcheck-consult-heading"
        className="space-y-2 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed"
      >
        <h2 id="factcheck-consult-heading" className="font-semibold">
          불편함을 참고 계속 쓰지는 마세요
        </h2>
        <p>{concernConsultation}</p>
      </aside>
      <section
        id="factcheck-sources"
        tabIndex={-1}
        aria-labelledby="factcheck-sources-heading"
        className="scroll-mt-24 space-y-4 border-t border-neutral-200 pt-5"
      >
        <h2 id="factcheck-sources-heading" className="text-lg font-semibold">
          공개 자료와 확인일
        </h2>
        <p className="text-sm leading-relaxed">
          기관의 일반 안내를 정리했어요. 각 자료의 대상과 한계를 함께 읽어주세요. 미국 자료의
          제도·표시 설명을 국내 법적 기준으로 해석하지 않아요.
        </p>
        <ul className="space-y-4">
          {Object.entries(factcheckSources).map(([id, source]) => (
            <li
              key={id}
              id={`factcheck-source-${id}`}
              tabIndex={-1}
              className="scroll-mt-24 space-y-3 rounded-xl border border-neutral-200 p-4 text-sm leading-relaxed"
            >
              <h3 className="font-semibold">{source.organization}</h3>
              <p>{source.title}</p>
              <p className="text-xs text-neutral-600">{source.scope}</p>
              <p>
                확인일: <time dateTime={factcheckCheckedOn}>2026년 12월 2일</time>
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
      <nav aria-label="팩트체크 다음 단계" className="grid gap-3">
        <Link href="/catalog/products/ingredients" className="button-secondary w-full">
          화장품 성분 사전
        </Link>
        <Link href="/catalog/products/guide" className="button-secondary w-full">
          스킨케어 입문 가이드
        </Link>
        <Link href="/catalog/products/sun-protection" className="button-secondary w-full">
          자외선 차단 가이드
        </Link>
      </nav>
      <MedicalDisclaimerNotice compact variant="cosmetic" />
    </div>
  );
}
