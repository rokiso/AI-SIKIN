import type { Metadata } from "next";
import { getAppUserSession } from "@/lib/session/server";
import { PageHeading } from "@/components/ui/PageHeading";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { RoutineWorkspace } from "@/components/routine/RoutineWorkspace";
export const metadata: Metadata = {
  title: "내 화장품 보관함",
  description: "루틴에 등록한 내 제품의 개봉일·표시 기한·보관 메모와 사용 상태를 함께 정리해요.",
};
export default async function CabinetPage() {
  const session = await getAppUserSession();
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="내 화장품 보관함"
        title="가진 제품, 표시부터 살펴봐요"
        description="루틴에 등록한 제품을 그대로 사용해요. 모르는 기한은 추정하지 않고 확인 필요로 남겨요."
      />
      <RoutineWorkspace
        key={session.userId ?? "trial"}
        isMember={session.isAuthenticated}
        view="cabinet"
      />
      <MedicalDisclaimerNotice compact />
    </div>
  );
}
