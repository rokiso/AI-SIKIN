import {
  assertIngredientCopy,
  beneficialIngredientDefinitions,
  defaultIngredientRules,
  normalizeIngredient,
} from "./ingredient-rules";

export const ingredientRoles = [
  { value: "moisture", label: "보습" },
  { value: "soothing", label: "진정" },
  { value: "sebum", label: "피지·각질 관리" },
  { value: "pigment", label: "색소 관리" },
  { value: "cleansing", label: "세정" },
  { value: "sensory", label: "향·사용감" },
] as const;
export type IngredientRole = (typeof ingredientRoles)[number]["value"];
export type IngredientRoleFilter = IngredientRole | "all";
export type DictionaryIngredient = {
  id: string;
  nameKo: string;
  englishName: string | null;
  aliases: string[];
  roles: IngredientRole[];
  descriptionKo: string;
  considerationKo: string;
  cautionKo: string;
};

// Discovery categories are editorial navigation, not efficacy or suitability scores.
// Descriptions and names below come from the existing public ingredient definitions.
const editorial: Record<
  string,
  { roles: IngredientRole[]; considerationKo: string; cautionKo?: string }
> = {
  세라마이드: {
    roles: ["moisture"],
    considerationKo:
      "보습 후에도 당기는 느낌이 남아, 수분 유지에 쓰이는 원료를 살펴보고 싶을 때 참고해요. 피부 겉의 지방 성분을 보완하는 성분군이에요.",
    cautionKo:
      "세라마이드는 성분군 이름이에요. 세라마이드엔피 등 구체적인 종류와 제품의 제형을 함께 확인해요. 성분군 이름만으로 모든 제품이 같다고 볼 수는 없어요.",
  },
  히알루론산: {
    roles: ["moisture"],
    considerationKo:
      "피부가 건조하게 느껴질 때, 수분 유지에 쓰이는 성분을 찾아보고 싶다면 살펴봐요.",
  },
  판테놀: {
    roles: ["moisture", "soothing"],
    considerationKo:
      "보습이나 진정 관리 제품의 성분표를 읽을 때 참고해요. 피부가 촉촉하고 부드럽게 유지되는 사용감을 살펴봐요.",
  },
  세라마이드엔피: {
    roles: ["moisture"],
    considerationKo:
      "세라마이드 성분군 중 제품에 실제로 어떤 종류가 들어 있는지 살펴볼 때 참고해요.",
  },
  글리세린: {
    roles: ["moisture"],
    considerationKo:
      "수분을 끌어당기는 보습 성분을 찾아볼 때 참고해요. 같은 성분이 있어도 끈적임과 보습감은 제품마다 다를 수 있어요.",
  },
  소듐하이알루로네이트: {
    roles: ["moisture"],
    considerationKo:
      "히알루론산 관련 원료가 성분표에 어떤 이름으로 적혀 있는지 살펴볼 때 참고해요. 구체적인 원료명은 제품 표시를 확인해요.",
  },
  나이아신아마이드: {
    roles: ["sebum", "pigment"],
    considerationKo:
      "피지나 피부 톤 고민에 관련된 제품의 성분표를 살펴볼 때 참고해요. 이 분류만으로 피지 감소나 미백 효과를 판단하지는 않아요.",
    cautionKo:
      "같은 성분이 있어도 함량과 배합은 제품마다 달라요. 제품의 기능성 표시와 사용법을 확인하고, 민감하게 느껴지면 사용 반응을 살펴봐요.",
  },
  병풀추출물: {
    roles: ["soothing"],
    considerationKo:
      "진정 관리 제품의 원료를 살펴볼 때 참고해요. 피부 컨디셔닝은 피부를 좋은 상태로 유지하기 위한 관리 용도를 뜻해요.",
    cautionKo:
      "식물 유래라는 이유만으로 모든 피부에 잘 맞는 것은 아니에요. 개인의 알레르기 경험과 사용 반응을 확인해요.",
  },
  변성알코올: {
    roles: ["sensory"],
    considerationKo:
      "제품 속 다른 성분을 녹이거나 가벼운 사용감을 만드는 원료를 살펴볼 때 참고해요. 모든 이름의 알코올이 같은 성분은 아니에요.",
  },
  향료: {
    roles: ["sensory"],
    considerationKo:
      "제품에 향이 나는 이유나 향 성분 표기를 알아보고 싶을 때 참고해요. 향에 불편을 느낀 경험이 있다면 표시를 살펴봐요.",
  },
  소듐라우릴설페이트: {
    roles: ["cleansing"],
    considerationKo:
      "세안 제품의 세정·거품 성분을 살펴볼 때 참고해요. 기름 성분과 물이 섞여 씻겨 나가도록 돕는 용도예요.",
  },
  소듐라우레스설페이트: {
    roles: ["cleansing"],
    considerationKo:
      "세안 제품의 거품과 세정 용도를 알아볼 때 참고해요. 이름이 비슷한 소듐라우릴설페이트와는 구분해요.",
  },
  살리실릭애씨드: {
    roles: ["sebum"],
    considerationKo:
      "모공·피지 고민과 함께 각질 정돈 제품의 성분을 살펴볼 때 참고해요. 이 원료가 있다는 사실만으로 제품의 효과를 확정하지 않아요.",
  },
  글라이콜릭애씨드: {
    roles: ["sebum"],
    considerationKo:
      "피부 표면의 각질을 정돈하는 제품을 살펴볼 때 참고해요. 피지·각질 관리 분류가 피지 분비를 줄인다는 뜻은 아니에요.",
  },
  페퍼민트오일: {
    roles: ["sensory"],
    considerationKo:
      "제품의 향이나 사용감에 관련된 원료를 살펴볼 때 참고해요. 식물에서 유래한 오일도 사용 반응이 다를 수 있어요.",
  },
};

const generalCaution =
  "전성분만으로 함량이나 완제품의 효과를 알 수는 없어요. 제형·배합·개인 반응이 다를 수 있으니 제품 사용법과 사용 후 느낌을 함께 확인해요.";

function entry(
  nameKo: string,
  englishName: string | null,
  aliases: string[],
  descriptionKo: string,
  sourceCaution?: string,
): DictionaryIngredient {
  const details = editorial[nameKo];
  if (!details) throw new Error("Ingredient dictionary editorial information missing");
  const cautionKo = sourceCaution ?? details.cautionKo ?? generalCaution;
  for (const copy of [
    nameKo,
    englishName ?? "",
    ...aliases,
    descriptionKo,
    details.considerationKo,
    cautionKo,
  ])
    assertIngredientCopy(copy);
  return {
    id: `ingredient-${normalizeIngredient(nameKo)}`,
    nameKo,
    englishName,
    aliases: [...new Set(aliases)],
    roles: details.roles,
    descriptionKo,
    considerationKo: details.considerationKo,
    cautionKo,
  };
}

export const dictionaryIngredients: DictionaryIngredient[] = [
  ...beneficialIngredientDefinitions.map((definition) =>
    entry(
      definition.nameKo,
      definition.aliases[0] ?? null,
      definition.aliases,
      definition.functionSummary,
    ),
  ),
  ...defaultIngredientRules.map((rule) =>
    entry(
      rule.standardName,
      rule.inciName,
      [...rule.aliases, ...(rule.inciName ? [rule.inciName] : [])],
      rule.descriptionKo,
      rule.reasonKo,
    ),
  ),
];

export const dictionaryScopeNotice =
  "등록된 대표 원료 설명과 별칭을 기준으로 한 사전이에요. 성분 하나만으로 제품 전체의 효과나 안전성을 단정할 수 없어요. 함량·제형·배합·개인 반응을 함께 살펴봐요.";

export function searchDictionary(
  query: string,
  role: IngredientRoleFilter,
): DictionaryIngredient[] {
  const tokens = query
    .normalize("NFKC")
    .trim()
    .split(/\s+/)
    .map(normalizeIngredient)
    .filter(Boolean);
  if (query.trim() && tokens.length === 0) return [];
  return dictionaryIngredients.filter((ingredient) => {
    if (role !== "all" && !ingredient.roles.includes(role)) return false;
    const names = [ingredient.nameKo, ingredient.englishName ?? "", ...ingredient.aliases].map(
      normalizeIngredient,
    );
    return tokens.every((token) => names.some((name) => name.includes(token)));
  });
}
