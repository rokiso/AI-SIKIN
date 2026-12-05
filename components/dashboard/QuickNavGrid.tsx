import Link from "next/link";
import { ArrowUpRight, CalendarDays, FlaskConical, BookOpen } from "lucide-react";

const destinations = [
  {
    href: "/catalog/products/sun-protection",
    title: "자외선 차단 가이드",
    description: "SPF·PA·사용법과 모자·그늘 활용을 살펴봐요",
    icon: BookOpen,
  },
  {
    href: "/routine",
    title: "내 스킨케어 루틴",
    description: "가진 제품과 아침·저녁 사용을 정리해요",
    icon: FlaskConical,
  },
  {
    href: "/catalog/products/concerns",
    title: "피부 고민별 관리 가이드",
    description: "새 제품보다 생활·사용 습관부터 살펴봐요",
    icon: BookOpen,
  },
  {
    href: "/catalog/products/guide",
    title: "스킨케어가 처음이라면",
    description: "토너·앰플·크림의 역할부터 알아봐요",
    icon: BookOpen,
  },
  {
    href: "/catalog/products",
    title: "맞춤 화장품 둘러보기",
    description: "내 피부와 성분을 기준으로",
    icon: FlaskConical,
  },
  {
    href: "/catalog/procedures",
    title: "비급여 시술 정보 가이드",
    description: "원리와 가격 범위를 차분히",
    icon: BookOpen,
  },
  {
    href: "/snapshot",
    title: "피부 기록 캘린더",
    description: "일상의 변화를 한 장씩",
    icon: CalendarDays,
  },
  {
    href: "/goals",
    title: "내 피부 관리 목표",
    description: "점수 없이 작은 관리 습관을 돌아봐요",
    icon: BookOpen,
  },
];

export function QuickNavGrid() {
  const primary = ["/snapshot", "/routine", "/goals"];
  const labels: Record<string, string> = {
    "/snapshot": "매일 기록",
    "/routine": "내 루틴",
    "/goals": "관리 목표",
  };
  return (
    <section aria-labelledby="dashboard-quicknav-heading" className="space-y-4 break-keep">
      <h2 id="dashboard-quicknav-heading" className="text-lg font-semibold text-neutral-900">
        나의 관리
      </h2>
      <nav aria-label="맞춤 관리 바로가기" className="space-y-5">
        <div className="grid grid-cols-3 gap-3">
          {primary.map((href) => {
            const item = destinations.find((d) => d.href === href)!;
            const Icon = item.icon;
            return (
              <Link
                key={href}
                href={href}
                aria-label={`${labels[href]} · ${item.title}`}
                className="flex min-h-24 flex-col items-center justify-center gap-3 rounded-2xl bg-surface-muted px-2 py-4 text-center text-sm font-semibold text-neutral-900"
              >
                <Icon
                  aria-hidden="true"
                  size={22}
                  strokeWidth={1.75}
                  className="text-primary-700"
                />
                {labels[href]}
              </Link>
            );
          })}
        </div>
        <details className="border-t border-neutral-100 pt-2">
          <summary className="disclosure-heading">
            가이드 더 보기<span aria-hidden="true">⌄</span>
          </summary>
          <div className="divide-y divide-neutral-100">
            {destinations
              .filter((d) => !primary.includes(d.href))
              .map(({ href, title }) => (
                <Link key={href} href={href} className="menu-row">
                  {title}
                  <ArrowUpRight aria-hidden="true" size={18} />
                </Link>
              ))}
          </div>
        </details>
      </nav>
    </section>
  );
}
