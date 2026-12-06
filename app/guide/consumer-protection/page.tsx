import type { Metadata } from "next";
import { PageHeading } from "@/components/ui/PageHeading";
import { PlatformDisclaimerCard } from "@/components/guide/PlatformDisclaimerCard";
import { ConsumerProtectionClientView } from "@/components/guide/ConsumerProtectionClientView";
export const metadata: Metadata = {
  title: "환불·분쟁 도움말",
  description:
    "제품 문제·피부 반응의 환불 요청과 시술 후 이상 반응에 필요한 자료·공식 상담 경로를 확인해요.",
};
export default async function ConsumerProtectionPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialTab = params.tab === "procedures" ? "procedures" : "cosmetics";
  return (
    <div className="space-y-6 break-keep [overflow-wrap:anywhere]">
      <PageHeading
        eyebrow="소비자 도움말"
        title="환불·분쟁 도움말"
        description="문제가 생겼을 때, 준비할 자료와 상담 창구를 확인해요."
      />
      <PlatformDisclaimerCard />
      <ConsumerProtectionClientView key={initialTab} initialTab={initialTab} />
    </div>
  );
}
