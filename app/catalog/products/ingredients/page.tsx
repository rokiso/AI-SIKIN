import type { Metadata } from "next";
import Link from "next/link";
import { IngredientDictionary } from "@/components/catalog/IngredientDictionary";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { PageHeading } from "@/components/ui/PageHeading";

export const metadata: Metadata = {
  title: "화장품 성분 사전",
  description:
    "한글·영문 성분 이름과 역할로 찾아보고, 원료의 역할·살펴볼 상황·주의점을 쉽게 알아보세요.",
};

export default function IngredientDictionaryPage() {
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="화장품 성분 사전"
        title="성분 이름, 쉽게 알아봐요"
        description="어려운 이름부터 외울 필요는 없어요. 제품에 적힌 성분을 검색하거나 역할별로 살펴보세요."
      />
      <IngredientDictionary />
      <nav aria-label="성분 사전 다음 단계" className="space-y-3 border-t border-neutral-200 pt-6">
        <Link href="/catalog/products/factcheck" className="button-secondary w-full">
          스킨케어 정보 팩트체크
        </Link>
        <Link href="/catalog/products/guide" className="button-secondary w-full">
          스킨케어 입문 가이드
        </Link>
        <Link href="/catalog/products" className="button-primary w-full">
          화장품 둘러보기
        </Link>
      </nav>
      <MedicalDisclaimerNotice compact variant="cosmetic" />
    </div>
  );
}
