"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { productKinds, type ProductInput, type OwnedProduct } from "@/lib/routine/types";

export function ProductForm({
  product,
  today,
  busy,
  save,
  close,
}: {
  product: OwnedProduct | null;
  today: string;
  busy: boolean;
  save: (value: ProductInput) => Promise<void>;
  close: () => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [kind, setKind] = useState<ProductInput["kind"]>(product?.kind ?? "MOISTURIZER");
  const [startedOn, setStartedOn] = useState(product?.startedOn ?? "");
  const [note, setNote] = useState(product?.note ?? "");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save({ name: name.trim(), kind, startedOn: startedOn || null, note: note.trim() });
  }
  const control =
    "mt-2 min-h-12 w-full min-w-0 max-w-full rounded-xl border border-neutral-300 bg-surface p-3 text-sm text-neutral-900";
  return (
    <form
      onSubmit={submit}
      aria-label={product ? "제품 수정" : "제품 등록"}
      className="space-y-4 rounded-2xl border border-primary-200 bg-primary-50 p-4"
    >
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <legend className="mb-3 font-semibold text-primary-800">
          {product ? "제품 정보 수정" : "실제로 가진 제품 등록"}
        </legend>
        <label htmlFor="routine-product-name" className="block text-sm font-medium">
          제품명 (필수)
          <input
            id="routine-product-name"
            ref={input}
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={control}
          />
        </label>
        <label htmlFor="routine-product-kind" className="block text-sm font-medium">
          제품 종류
          <select
            id="routine-product-kind"
            value={kind}
            onChange={(event) => {
              const value = event.target.value;
              if (value in productKinds) setKind(value as ProductInput["kind"]);
            }}
            className={control}
          >
            {Object.entries(productKinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="routine-product-start" className="block text-sm font-medium">
          사용 시작일 (선택)
          <input
            id="routine-product-start"
            type="date"
            max={today}
            value={startedOn}
            onChange={(event) => setStartedOn(event.target.value)}
            className={control}
          />
        </label>
        <label htmlFor="routine-product-note" className="block text-sm font-medium">
          제품 메모 (선택 · 200자)
          <textarea
            id="routine-product-note"
            maxLength={200}
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={control}
          />
        </label>
        <button type="submit" disabled={!name.trim() || busy} className="button-primary w-full">
          {busy ? "처리 중…" : product ? "제품 수정 완료" : "제품 등록 완료"}
        </button>
        <button type="button" onClick={close} className="button-secondary w-full">
          입력 취소
        </button>
      </fieldset>
    </form>
  );
}
