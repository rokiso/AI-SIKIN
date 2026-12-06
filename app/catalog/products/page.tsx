import { isCatalogPreviewOnly } from "@/lib/server-env";
import { catalogIdentity } from "@/lib/catalog/http";
import { getLatestCatalogReportId } from "@/lib/catalog/curationService";
import { SkinShop } from "@/components/catalog/SkinShop";
import { PageHeading } from "@/components/ui/PageHeading";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { ProductRecommendationsLoader } from "@/components/catalog/ProductRecommendationsLoader";
import { cosmeticDisclaimer } from "@/lib/catalog/types";
import Link from "next/link";
export const dynamic = "force-dynamic";
export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ reportId?: string | string[] }>;
}) {
  const params = await searchParams;
  const reportId = isCatalogPreviewOnly()
    ? null
    : params.reportId === undefined
      ? await getLatestCatalogReportId(await catalogIdentity())
      : params.reportId;
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="맞춤 화장품"
        title="화장품 찾기"
        description="내 피부 타입과 성분으로 골라보세요."
      />
      {reportId !== null && reportId !== undefined ? (
        <ProductRecommendationsLoader
          key={String(reportId)}
          reportId={typeof reportId === "string" ? reportId : ""}
        />
      ) : (
        <SkinShop />
      )}
      <details className="border-t border-neutral-100 pt-2">
        <summary className="disclosure-heading">
          화장품 가이드<span aria-hidden="true">⌄</span>
        </summary>
        <nav aria-label="화장품 가이드" className="divide-y divide-neutral-100">
          <Link href="/catalog/products/guide" className="menu-row">
            스킨케어가 처음이라면<span aria-hidden="true">›</span>
          </Link>
          <Link href="/catalog/products/ingredients" className="menu-row">
            화장품 성분 사전 · 이름과 역할로 찾아보기<span aria-hidden="true">›</span>
          </Link>
        </nav>
      </details>
      <p className="text-xs leading-relaxed text-neutral-600">{cosmeticDisclaimer}</p>
      <Link href="/guide/consumer-protection?tab=cosmetics" className="menu-row">
        제품 문제·트러블 환불 안내<span aria-hidden="true">›</span>
      </Link>
      <MedicalDisclaimerNotice compact variant="cosmetic" />
    </div>
  );
}
