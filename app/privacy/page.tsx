import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/ui/PageHeading";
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
    <div className="space-y-6 break-keep [overflow-wrap:anywhere]">
      <PageHeading
        eyebrow="개인정보·사진 관리"
        title="내 사진과 기록, 내가 관리해요"
        description="어떤 정보를 남겼는지 살펴보고, 지울 대상과 남길 기록을 직접 구분해요."
      />
      <section
        aria-labelledby="member-photo-processing"
        className="space-y-3 rounded-2xl border p-4 text-sm leading-relaxed"
      >
        <h2 id="member-photo-processing" className="text-lg font-semibold">
          회원 사진 기록 처리 안내
        </h2>
        <p>운영자 · {memberPhotoPolicy.operator}</p>
        <a className="button-secondary w-full" href={`mailto:${memberPhotoPolicy.email}`}>
          문의 · {memberPhotoPolicy.email}
        </a>
        <details>
          <summary className="min-h-12 cursor-pointer rounded-xl border p-3 font-semibold">
            사진 보관·호주 저장·동의 거부와 삭제 범위 읽기
          </summary>
          <p className="mt-3 whitespace-pre-wrap">{memberPhotoPolicy.content}</p>
        </details>
        <p>
          실제 사진 저장은 게시된 동의문과 본인의 동의를 확인한 뒤 이용할 수 있어요. 기기 내 체험
          모드에서는 서버에 사진을 전송하지 않아요.
        </p>
      </section>
      <section
        aria-labelledby="privacy-record-kinds"
        className="space-y-3 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed"
      >
        <h2 id="privacy-record-kinds" className="text-lg font-semibold">
          사진과 기록은 이렇게 달라요
        </h2>
        <dl className="space-y-3">
          <div>
            <dt className="font-semibold">문진·분석용 사진과 응답</dt>
            <dd>
              사진 분석을 선택했을 때의 업로드 사진, 문진 응답, 생성된 결과·추천을 관리해요. 문진만
              이용한 결과에는 사진이 없을 수 있어요.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">일일 피부 사진과 연결된 기록</dt>
            <dd>
              날짜별 사진과 그날 저장한 관리 안내를 돌아보는 용도예요. 사진 원본만 삭제하면
              날짜·관리 안내는 남고, 연결 기록까지 선택하면 해당 날짜의 사진 기록도 지워요.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">루틴·느낌 메모·관리 목표</dt>
            <dd>
              제품과 사용 습관, 직접 느낀 점을 정리하는 별도 기록이에요. 사진을 지워도 함께 지워지지
              않아요.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">상담 노트에 직접 담은 사본</dt>
            <dd>
              선택해 넣은 날짜·텍스트와 직접 적은 관찰·질문이에요. 사진 원본이 복사되는 것은 아니며,
              원본 기록을 지운 뒤에도 사본은 노트에 남아요. 노트에서 별도로 빼거나 삭제할 수 있어요.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">삭제 요청·완료 관리 정보</dt>
            <dd>
              대상 식별정보, 선택한 범위와 요청·완료 시각을 계정에 연결해 관리해요. 삭제된 사진을
              다시 표시하지 않고 실패한 처리를 이어가기 위한 정보이며 사진 원본은 포함하지 않아요.
              확정된 보관 기간은 확인이 필요해요.
            </dd>
          </div>
        </dl>
        <p>
          사진은 비공개 저장소에서 관리하며, 이 서비스의 사진 화면은 로그인과 본인 소유권을 확인해
          열어요. 이번 회원 사진 기록 개방에서는 외부 AI로 사진을 전송하거나 분석하지 않아요. 사진
          원본은 호주 시드니의 AWS S3에 저장하며, 직접 삭제하거나 회원 탈퇴 처리를 마칠 때까지
          보관해요.
        </p>
        <p>
          업로드 링크가 만료되거나 업로드 상태가 바뀌는 것만으로 사진 파일까지 삭제됐다고 안내하지
          않아요. 이 화면의 삭제는 저장소 삭제와 선택한 기록 처리가 모두 확인돼야 완료로 표시해요.
          백업·운영 로그의 확정된 보관 기간은 여기서 확인하지 못했어요.
        </p>
      </section>
      <nav aria-label="내 정보 관리 화면" className="grid gap-3">
        <Link href="/snapshot" className="button-secondary w-full">
          내 사진·피부 기록 확인
        </Link>
        <Link href="/snapshot/review" className="button-secondary w-full">
          내 피부 기록 돌아보기
        </Link>
        <Link href="/consultation" className="button-secondary w-full">
          상담 노트 사본 확인·수정·삭제
        </Link>
        <Link href="/routine" className="button-secondary w-full">
          루틴 제품·느낌 메모 관리
        </Link>
        <Link href="/mypage" className="button-secondary w-full">
          내 분석 결과·계정 확인
        </Link>
      </nav>
      <PrivacyWorkspace
        key={session.userId ?? "guest"}
        accountId={session.isAuthenticated ? session.userId : null}
      />
      {session.isAuthenticated && (
        <section
          aria-labelledby="privacy-account-delete"
          className="space-y-3 rounded-2xl border p-4 text-sm leading-relaxed"
        >
          <h2 id="privacy-account-delete" className="text-lg font-semibold">
            계정 전체를 정리하고 싶다면
          </h2>
          <p>
            회원 탈퇴는 사진 한 개 삭제와 범위가 달라요. 계정·동의 이력·분석 결과·사진
            기록·루틴·상담 노트 등 계정에 연결된 정보가 삭제돼요. 기존 탈퇴 확인창에서 실제 범위를
            읽고 직접 진행해 주세요.
          </p>
          {isAccountDeletionEnabled() ? (
            <AccountDeletionModal />
          ) : (
            <p>현재 계정 탈퇴 기능은 이용할 수 없어요. 사용할 수 있는 것으로 표시하지 않아요.</p>
          )}
        </section>
      )}
    </div>
  );
}
