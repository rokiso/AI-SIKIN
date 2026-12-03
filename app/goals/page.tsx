import type { Metadata } from "next";
import { getAppUserSession } from "@/lib/session/server";
import { getKstDate } from "@/lib/dashboard/date";
import { PageHeading } from "@/components/ui/PageHeading";
import { GoalsWorkspace } from "@/components/goals/GoalsWorkspace";
export const metadata: Metadata = {
  title: "내 피부 관리 목표",
  robots: { index: false, follow: false },
};
export default async function GoalsPage() {
  const session = await getAppUserSession();
  return (
    <div className="space-y-6 break-keep [overflow-wrap:anywhere]">
      <PageHeading
        eyebrow="내 피부 관리 목표"
        title="작은 관리 습관, 내 속도로"
        description="제품을 더 사거나 외모 점수를 높이기보다, 실천하고 싶은 습관을 1~3개 정하고 편하게 돌아봐요."
      />
      <aside className="rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed">
        진행 중·잠시 쉬기·마무리는 내가 고르는 상태예요. 순위·연속 달성·벌점은 없어요. 피부가
        좋아졌거나 특정 제품이 효과를 냈다고 자동 평가하지 않아요.
      </aside>
      <GoalsWorkspace
        key={session.userId ?? "trial"}
        isMember={session.isAuthenticated}
        accountId={session.userId ?? "trial"}
        today={getKstDate()}
      />
    </div>
  );
}
