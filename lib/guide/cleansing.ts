export const cleansingCheckedOn = "2026-12-02";
export const cleansingSources = {
  face: {
    organization: "미국피부과학회(AAD)",
    title: "Face washing 101",
    url: "https://www.aad.org/public/everyday-care/skin-care-basics/care/face-washing-101",
    scope: "일반 세안 안내 · 부드러운 클렌저, 손끝·미지근한 물, 마찰 피하기와 보습",
  },
  workout: {
    organization: "미국피부과학회(AAD)",
    title: "How to prevent acne caused by workouts",
    url: "https://www.aad.org/public/diseases/acne/causes/workouts",
    scope: "운동과 여드름에 관한 자료 중 메이크업 제거·깨끗한 수건·문지르지 않는 관리 원칙만 참고",
  },
  exfoliation: {
    organization: "미국피부과학회(AAD)",
    title: "How to exfoliate at home",
    url: "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/safely-exfoliate-at-home",
    scope:
      "각질 제거는 모두에게 필요한 관리가 아니며, 제품·도구를 겹치거나 과하게 사용하지 않도록 하는 안내",
  },
  mfds: {
    organization: "식품의약품안전처",
    title: "여름철 ‘자외선차단제’ 올바르게 사용하세요",
    url: "https://www.mfds.go.kr/brd/m_99/view.do?seq=50049",
    scope: "2026년 6월 5일 보도자료 및 첨부 PDF · 차단제 사용법·내수성 표시·귀가 후 세안 안내",
  },
} as const;
export type CleansingSourceId = keyof typeof cleansingSources;
export const cleansingTypes: ReadonlyArray<{
  id: string;
  title: string;
  description: string;
  check: string;
  sources: readonly CleansingSourceId[];
}> = [
  {
    id: "remover",
    title: "메이크업 제거용 제품",
    description:
      "메이크업을 지우는 용도로 표시된 제품이에요. 닦아내는 방식인지, 물로 헹구는 방식인지 실제 사용법을 살펴봐요.",
    check:
      "사용 가능한 부위와 마무리 방법을 확인해요. 메이크업을 했다는 이유만으로 모든 사람에게 같은 두 단계 세안을 정하지 않아요.",
    sources: ["workout"],
  },
  {
    id: "rinse",
    title: "물로 씻어내는 세안용 클렌저",
    description:
      "세정 후 물로 헹구는 사용법의 제품을 살펴봐요. 부드럽게 사용할 수 있는 제품인지, 씻은 뒤 심하게 당기거나 따갑지는 않은지 함께 확인해요.",
    check:
      "거품의 양이나 이름만으로 세정력·순함·나에게 맞는지를 단정하지 않아요. 제품 설명의 사용 방법과 내 반응을 먼저 봐요.",
    sources: ["face"],
  },
  {
    id: "exfoliating",
    title: "각질 제거를 겸한 제품·도구",
    description:
      "스크럽·브러시처럼 마찰을 주거나 각질 제거 성분을 사용하는 관리는 기본 세안과 목적이 달라요. 모두에게 필요한 단계는 아니에요.",
    check:
      "이미 쓰는 각질 관리 제품과 닦는 패드·도구를 겹치고 있는지 살펴봐요. 더 세게, 더 자주 한다고 더 좋은 관리가 되는 것은 아니에요.",
    sources: ["exfoliation"],
  },
];
export const cleansingSituations: ReadonlyArray<{
  id: string;
  title: string;
  points: readonly string[];
  sources: readonly CleansingSourceId[];
}> = [
  {
    id: "makeup",
    title: "메이크업 여부를 살펴볼 때",
    points: [
      "메이크업을 했다면 사용한 제품과 제거용 제품의 사용 부위·세정 안내를 확인해요. 닦아내는 과정에서도 세게 문지르지 않아요.",
      "메이크업을 하지 않았다면 그날 사용한 차단제·제품과 땀·피부 느낌을 살펴봐요. ‘누구나 무조건 이중 세안’ 또는 ‘세안할 필요 없음’으로 정하지 않아요.",
    ],
    sources: ["face", "workout"],
  },
  {
    id: "sunscreen",
    title: "자외선차단제를 사용한 날",
    points: [
      "사용한 차단제의 세정 방법과 내수성·지속내수성 표시를 살펴보고 제조·판매처 안내를 확인해요. 내수성 표시만으로 무조건 같은 클렌저나 두 번 세안이 필요하다고 판단하지 않아요.",
      "귀가 후에는 제품 잔여물이 남지 않도록 세안하되, 지워지지 않을까 걱정해 반복해서 강하게 씻기보다 실제 제품 사용법을 먼저 확인해요.",
    ],
    sources: ["mfds", "face"],
  },
  {
    id: "sweat",
    title: "운동하거나 땀을 많이 흘린 날",
    points: [
      "땀이 많이 난 뒤에는 부드럽게 씻는 관리를 살펴봐요. 운동 중 땀은 깨끗한 수건으로 가볍게 눌러 닦고 문지르지 않아요.",
      "운동 일정이 있다는 이유만으로 모두에게 같은 세안 횟수를 계산하지 않아요. 그날의 세안·각질 관리가 겹치는지와 제품 사용법, 씻은 뒤 느낌을 함께 확인해요.",
    ],
    sources: ["face", "workout", "exfoliation"],
  },
];
