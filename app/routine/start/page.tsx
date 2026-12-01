import type { Metadata } from "next";
import { getAppUserSession } from "@/lib/session/server";
import { PageHeading } from "@/components/ui/PageHeading";
import { RoutineWorkspace } from "@/components/routine/RoutineWorkspace";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
export const metadata: Metadata = {
  title: "새 화장품 시작하기",
  description: "보유 제품의 표시와 기존 루틴을 살펴보고 사용 시작일·느낌을 기존 기록에 남겨요.",
};
export default async function NewProductPage() {
  const session = await getAppUserSession();
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="새 화장품 시작하기"
        title="하나씩 살펴보고, 느낌을 남겨요"
        description="새 제품을 더 사기 전에 이미 가진 제품부터 살펴봐요. 표시된 사용법과 현재 루틴을 확인하고 관찰한 내용만 기록해요."
      />
      <RoutineWorkspace
        key={session.userId ?? "trial"}
        isMember={session.isAuthenticated}
        view="start"
      />
      <MedicalDisclaimerNotice compact />
    </div>
  );
}
