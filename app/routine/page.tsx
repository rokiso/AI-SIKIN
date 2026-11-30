import type { Metadata } from "next";
import { PageHeading } from "@/components/ui/PageHeading";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { RoutineWorkspace } from "@/components/routine/RoutineWorkspace";
import { getAppUserSession } from "@/lib/session/server";

export const metadata: Metadata = {
  title: "내 스킨케어 루틴",
  description: "이미 가진 제품으로 아침·저녁 관리를 정리하고, 오늘 사용 여부와 느낀 점을 기록해요.",
};
export default async function RoutinePage() {
  const session = await getAppUserSession();
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="내 스킨케어 루틴"
        title="가진 제품으로, 간단하게"
        description="지금 잘 맞는 제품부터 정리해요. 제품을 더 사거나 모든 단계를 채울 필요는 없어요."
      />
      <RoutineWorkspace key={session.userId ?? "trial"} isMember={session.isAuthenticated} />
      <MedicalDisclaimerNotice compact />
    </div>
  );
}
