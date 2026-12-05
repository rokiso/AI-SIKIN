import type { Metadata } from "next";
import Link from "next/link";
import { getAppUserSession } from "@/lib/session/server";
import { getKstDate } from "@/lib/dashboard/date";
import { PageHeading } from "@/components/ui/PageHeading";
import { SkinReviewWorkspace } from "@/components/review/SkinReviewWorkspace";
import "@/app/consultation/print.css";
export const metadata: Metadata = {
  title: "내 피부 기록 돌아보기",
  robots: { index: false, follow: false },
};
export default async function SkinReviewPage() {
  const session = await getAppUserSession();
  return (
    <div id="skin-review-page" className="space-y-6 break-keep [overflow-wrap:anywhere]">
      <PageHeading
        eyebrow="내 피부 기록 돌아보기"
        title="내 기록 돌아보기"
        description="사진·느낌 메모·등록한 제품 시작일을 함께 살펴보고, 상담에 가져갈 내용만 직접 골라요."
      />
      <p className="text-sm text-neutral-600">
        사진만으로 피부 개선 효과나 질환을 판단하지 않아요.
      </p>
      <details
        aria-label="기록을 해석할 때"
        className="space-y-2 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed"
      >
        <summary className="disclosure-heading">
          기록을 읽기 전에<span aria-hidden="true">⌄</span>
        </summary>
        <p>
          사진은 조명·촬영 각도·거리·주변 환경에 따라 달라 보일 수 있어요. 사진만으로 피부 개선
          점수나 질환 판단을 만들지 않아요.
        </p>
        <p>
          제품 사용 시점과 불편함이 겹쳐도 원인으로 단정할 수 없어요. 날짜별 관찰과 궁금한 점을 나눠
          살펴봐요. 불편함이 심하거나 지속되면 의료진에게 상담해 주세요.
        </p>
        <p>
          과거 루틴 배치 이력이 없는 날짜에 현재 루틴을 과거 기록처럼 표시하지 않아요. 없는 기록은
          ‘기록 없음’으로 남겨요.
        </p>
      </details>
      <Link href="/goals" className="button-secondary w-full">
        내 피부 관리 목표
      </Link>
      <SkinReviewWorkspace
        key={session.userId ?? "guest"}
        isMember={session.isAuthenticated}
        accountId={session.userId ?? ""}
        today={getKstDate()}
      />
    </div>
  );
}
