import Link from "next/link";
import type { Metadata } from "next";
import { getAppUserSession } from "@/lib/session/server";
import { PageHeading } from "@/components/ui/PageHeading";
import { ConsultationWorkspace } from "@/components/consultation/ConsultationWorkspace";
import "./print.css";
export const metadata: Metadata = {
  title: "피부 상담 준비 노트",
  robots: { index: false, follow: false },
};
export default async function ConsultationPage() {
  const session = await getAppUserSession();
  return (
    <div id="consultation-page" className="space-y-6 break-keep">
      <div className="print:hidden">
        <PageHeading
          eyebrow="피부 상담 준비 노트"
          title="관찰한 것과 궁금한 것을 나눠요"
          description="상담에서 말하고 싶은 내용을 직접 정리해요. 원인이나 피부 질환을 자동으로 판단하지 않아요."
        />
      </div>
      <Link href="/privacy" className="button-secondary w-full print:hidden">
        개인정보·사진 관리
      </Link>
      <ConsultationWorkspace key={session.userId ?? "trial"} isMember={session.isAuthenticated} />
    </div>
  );
}
