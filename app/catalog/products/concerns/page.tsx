import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { dictionaryIngredients } from "@/lib/catalog/ingredient-dictionary";
import { concernConsultation, concernGuides, concernSteps } from "@/lib/guide/concerns";

export const metadata: Metadata = {
  title: "피부 고민별 관리 가이드",
  description:
    "당김·건조함, 번들거림, 민감함·따가움, 잡티와 탄력 고민을 생활 습관과 기본 관리부터 살펴보세요.",
};

export default function SkinConcernGuidePage() {
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="피부 고민별 관리 가이드"
        title="고민이 생겼다면, 습관부터"
        description="새 제품을 사기 전에 지금 쓰는 제품의 양·횟수와 세안 방법부터 살펴봐요. 여러 고민을 함께 읽어도 괜찮아요."
      />
      <section
        aria-labelledby="concern-scope-heading"
        className="space-y-2 rounded-2xl border border-primary-200 bg-primary-50 p-4 text-sm leading-relaxed text-neutral-700"
      >
        <h2 id="concern-scope-heading" className="font-semibold text-primary-800">
          기본 관리가 먼저예요
        </h2>
        <p>
          아래 분류는 지금 느끼는 고민을 찾아보는 목차예요. 피부 타입이나 질환을 진단하지 않고, 치료
          효과도 보장하지 않아요. 같은 관리도 환경과 개인 반응에 따라 달라질 수 있어요.
        </p>
        <p>
          단계나 제품을 모두 늘릴 필요는 없어요. 한 번에 여러 가지를 바꾸기보다 지금 잘 맞는 관리를
          유지하며 살펴봐요.
        </p>
      </section>
      <section aria-labelledby="concern-list-heading" className="space-y-3">
        <h2 id="concern-list-heading" className="text-lg font-semibold text-neutral-900">
          지금 고민을 골라보세요
        </h2>
        <p className="text-sm leading-relaxed text-neutral-600">
          제목을 누르면 습관 점검부터 과한 관리 피하기까지 순서대로 펼쳐볼 수 있어요.
        </p>
        {concernGuides.map((guide) => {
          const ingredient = dictionaryIngredients.find(
            (item) => item.nameKo === guide.ingredient?.name,
          );
          return (
            <details
              key={guide.id}
              id={guide.id}
              className="group scroll-mt-24 rounded-2xl border border-neutral-200 bg-surface"
            >
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
                <h3 className="text-base font-semibold text-neutral-900">{guide.title}</h3>
                <ChevronDown
                  aria-hidden="true"
                  size={18}
                  strokeWidth={1.75}
                  className="shrink-0 text-neutral-600 group-open:rotate-180"
                />
              </summary>
              <div className="space-y-5 px-4 pb-5 text-sm leading-relaxed text-neutral-700">
                <p>{guide.introduction}</p>
                <ol className="space-y-5" aria-label={`${guide.title} 관리 순서`}>
                  {concernSteps.map((step, index) => (
                    <li key={step.key}>
                      <h4 className="font-semibold text-neutral-900">
                        <span className="mr-2 text-primary-700">0{index + 1}</span>
                        {step.title}
                      </h4>
                      <div className="mt-2 space-y-2">
                        {guide.steps[step.key].map((text) => (
                          <p key={text}>{text}</p>
                        ))}
                      </div>
                    </li>
                  ))}
                </ol>
                {(ingredient || guide.procedure) && (
                  <aside
                    aria-label={`${guide.title} 선택 참고 정보`}
                    className="space-y-3 border-t border-neutral-200 pt-4"
                  >
                    <p className="font-semibold text-neutral-900">더 궁금할 때만 살펴봐요</p>
                    {ingredient && guide.ingredient && (
                      <div className="space-y-2">
                        <p className="text-xs">
                          {guide.ingredient.context}. 성분 하나로 제품 전체의 효과나 안전성을
                          판단하지 않아요.
                        </p>
                        <Link
                          href={`/catalog/products/ingredients#${ingredient.id}`}
                          className="button-secondary w-full"
                        >
                          {ingredient.nameKo} 역할·주의점 보기
                        </Link>
                      </div>
                    )}
                    {guide.procedure && (
                      <div className="space-y-2">
                        <p className="text-xs">{guide.procedure.context}</p>
                        <Link
                          href={`/catalog/procedures?concern=${guide.procedure.concern}`}
                          className="button-secondary w-full"
                        >
                          {guide.title === "잡티 고민" ? "색소·잡티" : "탄력"} 시술 정보 선택해서
                          보기
                        </Link>
                      </div>
                    )}
                  </aside>
                )}
              </div>
            </details>
          );
        })}
      </section>
      <section
        aria-labelledby="concern-consult-heading"
        className="space-y-2 rounded-2xl border border-neutral-200 bg-surface-muted p-4 text-sm leading-relaxed text-neutral-700"
      >
        <h2 id="concern-consult-heading" className="font-semibold text-neutral-900">
          심하거나 계속 불편하다면
        </h2>
        <p>{concernConsultation}</p>
        <Link href="/catalog/products/cleansing" className="button-secondary w-full">
          세안·클렌징 가이드 보기
        </Link>
        <Link href="/consultation" className="button-secondary w-full">
          피부 상담 준비 노트 작성하기
        </Link>
      </section>
      <nav
        aria-label="고민별 가이드 다음 단계"
        className="space-y-3 border-t border-neutral-200 pt-6"
      >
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
