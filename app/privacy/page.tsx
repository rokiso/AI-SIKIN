import type { Metadata } from "next";
import Link from "next/link";
import { PrivacyWorkspace } from "@/components/privacy/PrivacyWorkspace";
import { AccountDeletionModal } from "@/components/mypage/AccountDeletionModal";
import { getAppUserSession } from "@/lib/session/server";
import { isAccountDeletionEnabled } from "@/lib/server-env";
import { memberPhotoPolicy } from "@/lib/privacy/member-photo-policy";
export const metadata: Metadata = {
  title: "개인정보·사진 관리",
  robots: { index: false, follow: false },
};
export default async function PrivacyPage() {
  const session = await getAppUserSession();
  return (
    <div className="space-y-8 break-keep [overflow-wrap:anywhere]">
      <header className="space-y-3 pt-2">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">사진 관리</h1>
        <p className="text-sm leading-relaxed text-neutral-600">
          남길 사진은 보관하고, 지울 사진은 직접 선택해요.
        </p>
      </header>
      <PrivacyWorkspace
        scheduledDeletion={Boolean(process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 32)}
        key={session.userId ?? "guest"}
        accountId={session.isAuthenticated ? session.userId : null}
      />
      <div className="divide-y divide-neutral-100 text-sm leading-relaxed">
        <details id="member-photo-processing" className="py-2">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between font-semibold">
            사진 보관·개인정보 안내 <span aria-hidden="true">⌄</span>
          </summary>
          <div className="space-y-4 pb-4 pt-3 text-neutral-600">
            <p>운영자 · {memberPhotoPolicy.operator}</p>
            <a className="button-secondary w-full" href={`mailto:${memberPhotoPolicy.email}`}>
              문의 · {memberPhotoPolicy.email}
            </a>
            <p className="whitespace-pre-wrap">{memberPhotoPolicy.content}</p>
          </div>
        </details>
        <details className="py-2">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between font-semibold">
            다른 기록 관리 <span aria-hidden="true">⌄</span>
          </summary>
          <nav aria-label="내 정보 관리 화면" className="grid gap-2 pb-4 pt-3">
            <Link href="/snapshot" className="button-secondary w-full">
              내 사진·피부 기록 확인
            </Link>
            <Link href="/consultation" className="button-secondary w-full">
              상담 노트 관리
            </Link>
            <Link href="/routine" className="button-secondary w-full">
              루틴·느낌 메모 관리
            </Link>
            <Link href="/mypage" className="button-secondary w-full">
              내 계정 확인
            </Link>
          </nav>
        </details>
        {session.isAuthenticated && (
          <details className="py-2">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between text-neutral-600">
              회원 탈퇴 <span aria-hidden="true">⌄</span>
            </summary>
            <div className="space-y-4 pb-4 pt-3">
              <p>
                사진 한 장 삭제와 달라요. 계정·동의 이력·분석 결과·사진 기록·루틴·상담 노트 등
                계정에 연결된 정보를 함께 삭제해요.
              </p>
              {isAccountDeletionEnabled() ? (
                <AccountDeletionModal />
              ) : (
                <p>지금은 탈퇴를 처리할 수 없어요. 문의처로 연락해 주세요.</p>
              )}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
