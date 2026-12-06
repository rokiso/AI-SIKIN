import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export const medicalNotices = {
  diagnostic:
    "본 AI 피부 분석 및 스킨케어 추천은 의학적 진료·진단·처방이 아닌 일상적인 피부 관리 참고용 큐레이션 가이드입니다. 피부 질환이 의심될 경우 전문의와 상담해 주세요.",
  procedure:
    "본 시술 정보는 특정 병·의원이나 의료진을 소개·알선·유인하지 않으며, 일반적인 원리와 공개된 가격 정보를 안내합니다. 개인별 견적이나 시술 권유가 아니며 의료진과 상담해 주세요.",
  cosmetic:
    "추천 화장품 정보는 질병의 예방·치료 효과가 아닌 화장품의 성분 특성과 일상 관리 참고 정보만을 안내합니다.",
} as const;

export function MedicalDisclaimerNotice({
  compact = false,
  variant = "diagnostic",
}: {
  compact?: boolean;
  variant?: "diagnostic" | "procedure" | "cosmetic" | "all";
}) {
  const detailContent = (
    <>
      <p className="mt-2">{medicalNotices.diagnostic}</p>
      {(variant === "procedure" || variant === "all") && (
        <p className="mt-2">{medicalNotices.procedure}</p>
      )}
      {(variant === "cosmetic" || variant === "all") && (
        <p className="mt-2">{medicalNotices.cosmetic}</p>
      )}
    </>
  );
  return (
    <aside
      aria-label={compact ? "진단 전 안내" : "서비스 이용 안내"}
      className="break-keep border-t border-neutral-200 bg-surface-muted px-5 py-5 text-xs leading-relaxed text-neutral-600 [overflow-wrap:anywhere]"
    >
      <p>
        {compact
          ? "이 서비스는 의학적 진단이 아닌 일상 스킨케어를 위한 참고용 가이드입니다."
          : "본 서비스의 분석 및 추천 결과는 의료 진단이나 치료를 대체할 수 없으며, 일상 스킨케어 관리를 위한 가이드입니다."}
      </p>
      {compact ? (
        detailContent
      ) : (
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-medium text-neutral-700">
            <ShieldCheck aria-hidden="true" size={16} strokeWidth={1.75} />
            이용 안내 자세히
          </summary>
          {detailContent}
          <Link href="/guide/consumer-protection" className="menu-row">
            환불·분쟁 도움말<span aria-hidden="true">›</span>
          </Link>
        </details>
      )}
    </aside>
  );
}
