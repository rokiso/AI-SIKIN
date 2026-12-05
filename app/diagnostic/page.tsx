import { SurveyEntry } from "@/components/diagnostic/SurveyEntry";
import { isDiagnosticPhotoEnabled } from "@/lib/server-env";
import { LocalPhotoPreview } from "@/components/photo/LocalPhotoPreview";
import { DiagnosticPhotoStep } from "@/components/diagnostic/DiagnosticPhotoStep";
import { MedicalDisclaimerNotice } from "@/components/layout/MedicalDisclaimerNotice";
import { Camera, Check } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

const preparations = [
  "얼굴 전체가 고르게 보이는 밝은 곳을 찾아주세요.",
  "필터 없이 카메라를 정면으로 바라봐 주세요.",
  "평소의 피부 상태를 떠올리며 문진에 답해주세요.",
];

export default function DiagnosticPage() {
  if (!isDiagnosticPhotoEnabled())
    return (
      <div className="space-y-6 break-keep">
        <PageHeading
          eyebrow="피부 문진"
          title="내 피부 습관 알아보기"
          description="문진으로 평소 피부 상태를 돌아봐요. 사진 AI 분석은 준비 중이에요."
        />
        <SurveyEntry />
        <details className="border-t border-neutral-100 pt-2">
          <summary className="disclosure-heading">
            사진 선택 체험<span aria-hidden="true">⌄</span>
          </summary>
          <div className="pt-4">
            <LocalPhotoPreview allowAdjustment />
          </div>
        </details>
        <MedicalDisclaimerNotice compact />
      </div>
    );
  return (
    <div className="break-keep">
      <PageHeading
        eyebrow="피부 진단"
        title="시작하기 전에 살펴봐요"
        description="정면 사진을 등록하고 피부 관리 가이드를 준비해 보세요. 사진 등록 후 12문항 문진으로 이어가거나, 문진부터 시작할 수 있어요."
      />
      <div className="mb-6">
        <MedicalDisclaimerNotice compact />
      </div>
      <section aria-labelledby="preparation-heading" className="rounded-2xl bg-surface-muted p-5">
        <Camera aria-hidden="true" strokeWidth={1.75} className="mb-4 h-7 w-7 text-primary-700" />
        <h2 id="preparation-heading" className="text-lg font-semibold text-neutral-900">
          편안하게 촬영을 준비해요
        </h2>
        <ul className="mt-4 space-y-4">
          {preparations.map((preparation) => (
            <li key={preparation} className="flex gap-3 text-sm leading-relaxed text-neutral-700">
              <Check
                aria-hidden="true"
                strokeWidth={1.75}
                className="mt-1 h-4 w-4 shrink-0 text-primary-700"
              />
              <span>{preparation}</span>
            </li>
          ))}
        </ul>
      </section>
      <DiagnosticPhotoStep />
    </div>
  );
}
