import { SocialAuthModal, LogoutButton } from "@/components/auth/SocialAuthModal";
import Link from "next/link";
import { ArrowRight, UserRound } from "lucide-react";
import { MyHistory } from "@/components/mypage/MyHistory";
import { PageHeading } from "@/components/ui/PageHeading";
import { getAppUserSession } from "@/lib/session/server";
import { AccountDeletionModal } from "@/components/mypage/AccountDeletionModal";
import { isAccountDeletionEnabled, isSnapshotMilestonesEnabled } from "@/lib/server-env";
import { StreakBadge } from "@/components/snapshot/StreakBadge";

export default async function MyPage() {
  const session = await getAppUserSession();
  return (
    <div className="space-y-6 break-keep">
      <PageHeading
        eyebrow="마이페이지"
        title="나의 피부 관리 모아보기"
        description="피부 분석 결과와 매일의 기록을 한곳에서 돌아보는 공간이에요."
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
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          {session.isAuthenticated
            ? "저장한 피부 분석 결과와 일상 관리 기록을 확인해 보세요."
            : "로그인하면 이 기기의 진단 이력을 계정과 연결하고 일상 관리 기록을 보관할 수 있어요."}
        </p>
        {session.isAuthenticated ? <LogoutButton /> : <SocialAuthModal />}
      </section>
      <MyHistory />
      <Link href="/goals" className="button-secondary w-full">
        내 피부 관리 목표
      </Link>
      <Link href="/privacy" className="button-secondary w-full">
        개인정보·사진 관리
      </Link>
      <Link href="/snapshot/review" className="button-secondary w-full">
        내 피부 기록 돌아보기
      </Link>
      <Link href="/consultation" className="button-secondary w-full">
        피부 상담 준비 노트
      </Link>
      <Link href="/routine" className="button-secondary w-full">
        내 스킨케어 루틴
      </Link>
      <Link href="/routine/cabinet" className="button-secondary w-full">
        내 화장품 보관함
      </Link>
      {session.isAuthenticated && isSnapshotMilestonesEnabled() && <StreakBadge />}
      <Link href="/snapshot" className="button-secondary flex justify-between">
        데일리 기록 안내
        <ArrowRight aria-hidden="true" strokeWidth={1.75} className="h-4 w-4 shrink-0" />
      </Link>
      {session.isAuthenticated &&
        (isAccountDeletionEnabled() ? (
          <AccountDeletionModal />
        ) : (
          <p className="text-sm leading-relaxed text-neutral-600">
            회원 탈퇴 기능은 준비 중입니다.
          </p>
        ))}
    </div>
  );
}
