import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function DashboardHeroOnboarding() {
  return (
    <section className="space-y-5 pt-2">
      <h1 className="text-2xl font-bold leading-snug tracking-tight text-neutral-900">
        내 피부 관리,
        <br />
        어디서부터 시작할까요?
      </h1>
      <p className="text-sm leading-relaxed text-neutral-600">
        12문항으로 평소 피부 습관부터 살펴봐요.
      </p>
      <Link href="/diagnostic" className="button-primary flex w-full justify-between">
        피부 문진 시작하기
        <ArrowRight aria-hidden="true" size={20} strokeWidth={1.75} />
      </Link>
      <p className="text-xs leading-relaxed text-neutral-600">
        문진 기반 참고 안내예요. 사진 AI 분석은 준비 중이에요.
      </p>
    </section>
  );
}
