"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { cabinetStatuses, emptyCabinetInfo, type CabinetInfo } from "@/lib/routine/cabinet";
import type { OwnedProduct } from "@/lib/routine/types";

export function CabinetForm({
  product,
  today,
  busy,
  save,
  close,
}: {
  product: OwnedProduct;
  today: string;
  busy: boolean;
  save: (storage: CabinetInfo) => Promise<void>;
  close: () => void;
}) {
  const original = product.storage ?? emptyCabinetInfo();
  const [openedOn, setOpenedOn] = useState(original.openedOn ?? "");
  const [expiresOn, setExpiresOn] = useState(original.expiresOn ?? "");
  const [amount, setAmount] = useState(original.periodAfterOpening?.amount.toString() ?? "");
  const [unit, setUnit] = useState<"MONTHS" | "DAYS">(
    original.periodAfterOpening?.unit ?? "MONTHS",
  );
  const [note, setNote] = useState(original.storageNote);
  const [status, setStatus] = useState<CabinetInfo["status"]>(original.status);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, []);
  const inputClass =
    "mt-2 min-h-12 w-full min-w-0 max-w-full rounded-xl border border-neutral-300 bg-surface p-3 text-sm";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save({
      openedOn: openedOn || null,
      expiresOn: expiresOn || null,
      periodAfterOpening: amount ? { amount: Number(amount), unit } : null,
      storageNote: note.trim(),
      status,
    });
  }
  return (
    <form
      onSubmit={submit}
      aria-label={`${product.name} 보관 정보 편집`}
      className="space-y-4 rounded-xl bg-surface-muted p-4"
    >
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <legend className="mb-3 font-semibold">{product.name} 보관 정보</legend>
        <label htmlFor="cabinet-opened" className="block text-sm font-medium">
          개봉일 (선택)
          <input
            ref={first}
            id="cabinet-opened"
            type="date"
            max={today}
            value={openedOn}
            onChange={(event) => setOpenedOn(event.target.value)}
            className={inputClass}
          />
        </label>
        <p className="text-xs leading-relaxed text-neutral-600">
          사용 시작일을 개봉일로 옮겨 적지 않아요. 모르는 날짜는 비워두면 확인 필요로 남아요.
        </p>
        <label htmlFor="cabinet-expiry" className="block text-sm font-medium">
          제품에 표시된 사용기한 (선택)
          <input
            id="cabinet-expiry"
            type="date"
            value={expiresOn}
            onChange={(event) => setExpiresOn(event.target.value)}
            className={inputClass}
          />
        </label>
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium">표시된 개봉 후 사용기간 (선택)</legend>
          <label htmlFor="cabinet-period" className="mt-2 block text-xs">
            기간 숫자
            <input
              id="cabinet-period"
              type="number"
              inputMode="numeric"
              min={1}
              max={unit === "MONTHS" ? 120 : 3650}
              step={1}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className={inputClass}
            />
          </label>
          <label htmlFor="cabinet-period-unit" className="mt-3 block text-xs">
            기간 단위
            <select
              id="cabinet-period-unit"
              value={unit}
              onChange={(event) => setUnit(event.target.value === "DAYS" ? "DAYS" : "MONTHS")}
              className={inputClass}
            >
              <option value="MONTHS">개월</option>
              <option value="DAYS">일</option>
            </select>
          </label>
        </fieldset>
        <p className="text-xs leading-relaxed text-neutral-600">
          제품에 표시된 숫자와 단위를 확인했을 때만 입력해요. 월만 있거나 다른 문구로 표시됐다면
          날짜를 만들지 말고 아래 메모에 그대로 적어주세요. 앱에서 기한을 계산하거나 추정하지
          않아요.
        </p>
        <label htmlFor="cabinet-note" className="block text-sm font-medium">
          보관 메모 (선택 · 300자)
          <textarea
            id="cabinet-note"
            rows={3}
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={inputClass}
          />
        </label>
        <label htmlFor="cabinet-status" className="block text-sm font-medium">
          사용 상태
          <select
            id="cabinet-status"
            value={status}
            onChange={(event) => {
              const value = event.target.value;
              if (value === "IN_USE" || value === "FINISHED" || value === "STOPPED")
                setStatus(value);
            }}
            className={inputClass}
          >
            {Object.entries(cabinetStatuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm leading-relaxed">
          완료·중단으로 저장하면 아침·저녁 배치와 오늘 사용 체크에서 빠져요. 제품·보관 정보와 느낌
          메모는 남아요. 사용 중으로 되돌려도 자동 배치하지 않아요.
        </p>
        <button type="submit" disabled={busy} className="button-primary w-full">
          {busy ? "보관 정보 처리 중…" : "보관 정보 저장"}
        </button>
        <button type="button" onClick={close} className="button-secondary w-full">
          보관 정보 입력 취소
        </button>
      </fieldset>
    </form>
  );
}
