import type { Metadata } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { ProductComparison } from "@/components/catalog/ProductComparison";
import { PageHeading } from "@/components/ui/PageHeading";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { AuthError } from "@/lib/auth/response";
import { catalogIdentity } from "@/lib/catalog/http";
import { comparisonQuerySchema, type ComparisonData } from "@/lib/catalog/comparison-types";
import { getProductComparison } from "@/lib/catalog/comparison-service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "화장품 비교",
  description: "같은 종류의 상품을 최대 3개 골라 확인된 가격·용량·성분과 정보 출처를 비교해요.",
};
export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = comparisonQuerySchema.safeParse(await searchParams);
  const heading = (
    <PageHeading
      eyebrow="화장품 비교"
      title="우승보다, 차이를 살펴봐요"
      description="같은 종류를 최대 3개까지 비교해요. 가격이나 함량만으로 품질·안전성·피부 적합성을 판단하지 않아요."
    />
  );
  if (!parsed.success)
    return (
      <div className="space-y-6">
        {heading}
        <div role="alert" className="space-y-3 rounded-2xl border border-neutral-200 p-4">
          <p>비교 조건을 확인해 주세요. 같은 종류의 상품을 중복 없이 최대 3개 골라 주세요.</p>
          <Link href="/catalog/products" className="button-secondary w-full">
            상품 목록에서 다시 선택
          </Link>
        </div>
      </div>
    );
  let data: ComparisonData;
  try {
    data = await getProductComparison(parsed.data, await catalogIdentity());
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AuthError)
      return (
        <div className="space-y-6">
          {heading}
          <section role="alert" className="space-y-3 rounded-2xl border border-neutral-200 p-4">
            <h2 className="font-semibold">선택한 상품을 다시 확인해 주세요</h2>
            <p className="text-sm leading-relaxed">{error.message}</p>
            <Link href="/catalog/products" className="button-secondary w-full">
              상품 목록에서 다시 선택
            </Link>
            <Link href="/mypage" className="button-secondary w-full">
              로그인·내 리포트 확인
            </Link>
          </section>
        </div>
      );
    console.error("[catalog-compare] Comparison read failed");
    throw new Error("Comparison unavailable");
  }
  return (
    <div className="space-y-6 break-keep">
      {heading}
      <ProductComparison data={data} />
      <MedicalDisclaimerNotice compact variant="cosmetic" />
    </div>
  );
}
