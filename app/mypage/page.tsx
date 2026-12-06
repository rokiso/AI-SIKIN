import { CsatSurveyGate } from "@/components/diagnostic/CsatSurveyGate";
import { SocialAuthModal, LogoutButton } from "@/components/auth/SocialAuthModal";
import Link from "next/link";
import { ChevronRight, UserRound } from "lucide-react";
import { MyHistory } from "@/components/mypage/MyHistory";
import { PageHeading } from "@/components/ui/PageHeading";
import { getAppUserSession } from "@/lib/session/server";
import { AccountDeletionModal } from "@/components/mypage/AccountDeletionModal";
import {
  isCsatEnabled,
  isAccountDeletionEnabled,
  isSnapshotMilestonesEnabled,
} from "@/lib/server-env";
import { StreakBadge } from "@/components/snapshot/StreakBadge";

export default async function MyPage() {
  const session = await getAppUserSession();
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="마이페이지"
        title="마이페이지"
        description="내 기록과 계정을 관리해요."
      />
      <section className="rounded-2xl bg-surface-muted p-5">
        <UserRound
          aria-hidden="true"
          strokeWidth={1.75}
          className="mb-3 h-6 w-6 text-primary-700"
        />
        <h2 className="text-lg font-semibold text-neutral-900">
          {session.isAuthenticated
            ? `${session.nickname ?? "회원"}님, 반가워요`
            : "게스트로 둘러보고 있어요"}
        </h2>
        {!session.isAuthenticated && (
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            로그인하면 내 기록을 계정에 보관할 수 있어요.
          </p>
        )}
        {!session.isAuthenticated && <SocialAuthModal />}
      </section>
      <MyHistory />
      {session.isAuthenticated && isCsatEnabled() && <CsatSurveyGate />}
      <nav aria-label="내 관리 메뉴" className="divide-y divide-neutral-100">
        {[
          ["/snapshot", "매일 기록"],
          ["/routine", "내 스킨케어 루틴"],
          ["/routine/cabinet", "내 화장품 보관함"],
          ["/goals", "내 피부 관리 목표"],
          ["/snapshot/review", "내 피부 기록 돌아보기"],
          ["/consultation", "피부 상담 준비 노트"],
          ["/privacy", "개인정보·사진 관리"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="menu-row">
            {label}
            <ChevronRight aria-hidden="true" size={18} />
          </Link>
        ))}
      </nav>
      {session.isAuthenticated && isSnapshotMilestonesEnabled() && <StreakBadge />}
      {session.isAuthenticated && (
        <details className="border-t border-neutral-100 pt-2">
          <summary className="disclosure-heading">
            계정 관리<span aria-hidden="true">⌄</span>
          </summary>
          <div className="space-y-4 pt-4">
            <LogoutButton />
            {isAccountDeletionEnabled() ? (
              <AccountDeletionModal />
            ) : (
              <p className="text-sm leading-relaxed text-neutral-600">
                회원 탈퇴 기능은 준비 중입니다.
              </p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
