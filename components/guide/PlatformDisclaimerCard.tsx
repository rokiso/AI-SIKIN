export function PlatformDisclaimerCard({
  customTitle = "서비스 역할 안내",
  className = "",
}: {
  customTitle?: string;
  className?: string;
}) {
  return (
    <aside
      aria-label="플랫폼 역할과 책임 안내"
      className={`space-y-2 rounded-2xl bg-surface-muted p-4 text-sm leading-relaxed text-neutral-700 ${className}`}
    >
      <h2 className="font-semibold text-neutral-900">{customTitle}</h2>
      <p>
        미루비아는 화장품의 직접 판매자나 의료기관이 아닌 피부 관리 정보 제공 서비스입니다.
        환불·보상·분쟁의 개별 판단은 판매처와 접수기관에 확인하세요.
      </p>
      <p className="text-xs text-neutral-600">
        이 안내는 개별 사건의 의료·법률 판단이나 보상 결과를 보장하지 않으며, 서비스에 적용되는 법정
        책임을 일괄 배제하는 뜻도 아닙니다.
      </p>
    </aside>
  );
}
