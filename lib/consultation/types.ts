import { z } from "zod";

export const noteFields = [
  {
    key: "onset",
    label: "고민을 느끼기 시작한 시점",
    hint: "정확하지 않으면 ‘지난주쯤’, ‘잘 모르겠음’처럼 적어도 괜찮아요.",
    max: 200,
  },
  {
    key: "circumstances",
    label: "불편했던 상황과 관찰한 사실",
    hint: "언제, 어느 부위에서, 어떤 느낌이 있었는지 적어봐요. 원인을 확정할 필요는 없어요.",
    max: 1200,
  },
  {
    key: "changes",
    label: "최근 바꾼 제품이나 생활 습관",
    hint: "사용량·횟수·세안·수면·환경 등 바뀐 점을 적어요. 바뀐 점이 곧 원인이라는 뜻은 아니에요.",
    max: 1200,
  },
  {
    key: "questions",
    label: "상담에서 물어볼 질문",
    hint: "관찰과 구분해 궁금한 점을 적어요. 예: 지금 쓰는 제품의 사용 횟수를 어떻게 조절할까요?",
    max: 1200,
  },
] as const;
export const fieldsSchema = z
  .object({
    onset: z.string().trim().max(200),
    circumstances: z.string().trim().max(1200),
    changes: z.string().trim().max(1200),
    questions: z.string().trim().max(1200),
  })
  .strict();
export type NoteFields = z.infer<typeof fieldsSchema>;
export const emptyFields = (): NoteFields => ({
  onset: "",
  circumstances: "",
  changes: "",
  questions: "",
});
export const refSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("PRODUCT"), id: z.uuid() }).strict(),
  z.object({ kind: z.literal("FEELING"), id: z.iso.date() }).strict(),
  z.object({ kind: z.literal("SNAPSHOT"), id: z.uuid() }).strict(),
]);
export const excerptSchema = z
  .object({ ref: refSchema, title: z.string().min(1).max(200), text: z.string().max(1200) })
  .strict();
export type Excerpt = z.infer<typeof excerptSchema>;
export const sourceKey = (source: Excerpt) => `${source.ref.kind}:${source.ref.id}`;
export const noteSchema = z
  .object({ fields: fieldsSchema, excerpts: z.array(excerptSchema).max(20) })
  .strict()
  .refine(
    (note) => new Set(note.excerpts.map(sourceKey)).size === note.excerpts.length,
    "같은 기록을 중복으로 포함할 수 없어요.",
  );
export type ConsultationNote = z.infer<typeof noteSchema>;
export const stateSchema = z.object({
  revision: z.number().int().nonnegative(),
  note: noteSchema.nullable(),
});
export type NoteState = z.infer<typeof stateSchema>;
export const mutationSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("save"), revision: z.number().int().nonnegative(), note: noteSchema })
    .strict(),
  z.object({ type: z.literal("clear"), revision: z.number().int().nonnegative() }).strict(),
]);
export type NoteMutation = z.infer<typeof mutationSchema>;
export function formatNote(note: ConsultationNote) {
  return [
    "MIRUVIA 피부 상담 준비 노트",
    "사용자가 정리한 관찰과 질문입니다. 원인·질환을 판단한 결과가 아닙니다.",
    ...noteFields.map(
      (field) =>
        `${field.key === "questions" ? "[궁금한 점]" : "[관찰·기억]"} ${field.label}\n${note.fields[field.key] || "기록하지 않음"}`,
    ),
    "[직접 선택한 기존 기록]",
    ...(note.excerpts.length
      ? note.excerpts.map((s) => `${s.title}\n${s.text}`)
      : ["포함한 기록 없음"]),
    "선택한 기록은 노트에 포함할 당시의 내용이며 현재 기록과 다를 수 있습니다. 사진과 자동 분석 결과는 포함하지 않습니다.",
  ].join("\n\n");
}
