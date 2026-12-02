export const factcheckCheckedOn = "2026-12-02";

export const factcheckSources = {
  origin: {
    organization: "미국 식품의약국(FDA)",
    title: "유기농 화장품 안내 (Organic Cosmetics)",
    url: "https://www.fda.gov/cosmetics/cosmetics-labeling-claims/organic-cosmetics",
    scope:
      "성분의 출처만으로 안전성을 판단할 수 없다는 설명. 미국의 유기농 표시 제도를 국내 천연·유기농 인증 기준으로 옮기지 않아요.",
  },
  irritation: {
    organization: "미국피부과학회(AAD)",
    title:
      "안티에이징 제품 사용 안내 (How to get maximum results from anti-aging skin care products)",
    url: "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/maximize-anti-aging-products",
    scope:
      "안티에이징 제품의 따가움·화끈거림, 사용법 준수와 여러 제품을 함께 늘릴 때의 자극 안내만 참고해요. 원문의 사전 시험 기간·효과 대기 시간을 개인별 일정으로 제시하지 않아요.",
  },
  price: {
    organization: "미국피부과학회(AAD)",
    title: "안티에이징 제품 선택 안내 (How to select anti-aging skin care products)",
    url: "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/selecting-anti-aging-products",
    scope:
      "여러 가격대의 제품이 효과를 낼 수 있다는 안내와 보습·자외선 차단 중심의 선택 원칙. 모든 화장품의 가격별 효과를 직접 비교한 연구는 아니에요.",
  },
  aha: {
    organization: "미국 식품의약국(FDA)",
    title: "알파하이드록시산 안내 (Alpha Hydroxy Acids)",
    url: "https://www.fda.gov/cosmetics/cosmetic-ingredients/alpha-hydroxy-acids",
    scope:
      "AHA의 작용은 종류·농도·pH·다른 성분에 따라 달라진다는 사례와 자외선 주의. 이 사례를 모든 성분의 적정 함량이나 제품 안전 기준으로 일반화하지 않아요.",
  },
  basics: {
    organization: "미국피부과학회(AAD)",
    title: "건강한 피부를 위한 관리 (Dermatologist tips for healthy skin)",
    url: "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/healthier-looking-skin",
    scope:
      "부드러운 세안, 피부의 필요에 맞는 제품과 자외선 차단의 일반 안내. 토너·앰플 각각의 효과나 필수성을 직접 비교한 자료는 아니에요.",
  },
} as const;

export type FactcheckSourceId = keyof typeof factcheckSources;
export const factcheckSections = [
  ["claim", "어떤 주장인지"],
  ["confirmed", "확인된 내용"],
  ["conditions", "조건에 따라 달라지는 점"],
  ["labels", "내 제품에서 확인할 표시"],
] as const;

export const skincareClaims: ReadonlyArray<{
  id: string;
  title: string;
  shortTitle: string;
  interpretation: string;
  content: Record<(typeof factcheckSections)[number][0], readonly string[]>;
  sources: readonly FactcheckSourceId[];
}> = [
  {
    id: "natural",
    title: "천연 성분이면 무조건 순하다",
    shortTitle: "천연과 순함",
    interpretation: "성분의 출처만으로 일반화하기 어려워요",
    content: {
      claim: [
        "‘천연’이나 ‘식물 유래’라는 말만으로 누구에게나 자극이 적고 알레르기가 없다고 생각하는 주장이에요.",
      ],
      confirmed: [
        "FDA는 성분의 출처가 안전성을 결정하지 않으며, 식물에도 알레르기를 일으킬 수 있는 물질이 있다고 설명해요. 천연이라는 이유만으로 무자극을 보장할 수는 없어요.",
      ],
      conditions: [
        "그렇다고 천연 성분이 모두 위험하거나 합성 성분이 모두 순하다는 뜻도 아니에요. 실제 성분·함량·전체 제형·사용 부위와 개인 반응을 함께 봐야 해요.",
        "‘천연’과 ‘유기농’은 같은 뜻으로 볼 수 없어요. 이 페이지는 국내 인증 여부나 개별 제품의 안전성을 판정하지 않아요.",
      ],
      labels: [
        "앞면의 홍보 문구뿐 아니라 전성분, 사용 부위·주의사항을 읽어요. 이미 알레르기가 있다고 확인받은 성분이 있다면 그 성분명도 살펴봐요. 표시에 모르는 점은 제조·판매처에 확인해요.",
      ],
    },
    sources: ["origin"],
  },
  {
    id: "stinging",
    title: "따가워야 효과가 있다",
    shortTitle: "따가움과 효과",
    interpretation: "따가움을 효과의 증거로 삼기 어려워요",
    content: {
      claim: [
        "바른 뒤 따갑거나 화끈거리면 성분이 잘 작용하는 것이니 계속 참아야 한다는 주장이에요.",
      ],
      confirmed: [
        "AAD는 안티에이징 화장품을 쓸 때 따갑거나 화끈거리는 제품은 사용을 중단하도록 안내해요. 불편한 감각을 효과의 크기나 ‘잘 맞는다’는 증거로 여기지 않아요.",
      ],
      conditions: [
        "느낌만으로 자극의 원인이나 피부 질환을 알아낼 수는 없어요. 함량·제형·사용 부위·빈도와 함께 쓰는 제품 등 사용 상황을 살펴봐요.",
        "의료진이 처방한 제품은 별도 사용 지침이 있을 수 있으므로 임의로 적용하지 말고 처방한 의료진에게 확인해요. 화장품의 불편함을 무조건 ‘적응 중’이라며 참거나 사용량을 늘리지 않아요.",
      ],
      labels: [
        "화장품의 사용량·횟수·피해야 할 부위·이상 반응 시 주의사항을 확인해요. 불편한 화장품은 사용을 멈추고, 증상이 심하거나 지속되면 의료진에게 상담해요.",
      ],
    },
    sources: ["irritation"],
  },
  {
    id: "price-concentration",
    title: "비싸거나 성분 함량이 높으면 더 좋다",
    shortTitle: "가격·함량과 품질",
    interpretation: "가격·함량 하나로 제품 전체를 평가하기 어려워요",
    content: {
      claim: [
        "가격이나 대표 성분의 숫자가 높을수록 효과·품질·나에게 맞는 정도도 항상 높아진다는 주장이에요.",
      ],
      confirmed: [
        "AAD는 효과를 낼 수 있는 안티에이징 제품이 여러 가격대에 있다고 설명해요. 비싼 가격 자체가 더 나은 결과를 보장하지 않아요.",
        "FDA는 AHA의 각질 제거 작용이 종류·농도뿐 아니라 pH와 다른 성분에도 달려 있다고 설명해요. 한 성분의 숫자만으로 완제품을 비교하기 어렵다는 구체적인 사례예요.",
      ],
      conditions: [
        "함량은 일부 성분·목적에서 중요한 정보일 수 있어요. 다만 높을수록 항상 더 좋은 것은 아니며, 제형·사용법·개인 반응도 함께 봐야 해요. AHA의 조건을 모든 성분에 같은 기준으로 적용할 수는 없어요.",
        "제품끼리 직접 비교한 근거가 없다면 어느 쪽이 더 효과적이거나 안전한지는 확인 필요예요. 값이 싸다는 이유로 더 좋거나 동등하다고 단정하지도 않아요.",
      ],
      labels: [
        "표시된 숫자가 어떤 성분이나 혼합 원료의 함량인지, 단위와 설명이 무엇인지 확인해요. 공개되지 않은 함량은 전성분만 보고 계산하지 않아요. 제품의 목적·사용법·주의사항과 용량도 함께 읽어요.",
      ],
    },
    sources: ["price", "aha"],
  },
  {
    id: "mandatory-steps",
    title: "토너·앰플은 반드시 써야 한다",
    shortTitle: "토너·앰플의 필요성",
    interpretation: "모두에게 필수라는 근거는 확인하지 못했어요",
    content: {
      claim: [
        "피부 상태나 가진 제품과 상관없이 토너와 앰플을 반드시 각각 추가해야 기본 관리가 완성된다는 주장이에요.",
      ],
      confirmed: [
        "확인한 AAD 기본 관리·제품 선택 안내는 부드러운 세안, 피부의 필요에 맞는 제품, 보습과 자외선 차단을 중심으로 설명해요. 토너·앰플을 모든 사람의 필수 단계로 제시하지는 않아요.",
      ],
      conditions: [
        "기본 안내에 필수로 나오지 않는다는 사실이 토너·앰플이 모두 불필요하거나 효과가 없다는 직접 증거는 아니에요. 이 자료만으로 제품 종류 전체의 효과를 비교할 수는 없어요.",
        "지금 쓰는 제품의 역할이 겹치는지, 보습감·사용감이 편한지 먼저 살펴봐요. 필요한 역할과 개인 반응에 따라 선택할 수 있으며, 이름이나 단계 수만으로 품질을 판단하지 않아요.",
      ],
      labels: [
        "가진 제품의 용도·사용법·전성분을 확인하고 비슷한 역할을 겹쳐 더하고 있지는 않은지 봐요. 이미 잘 맞는 기본 관리를 유지하며 추가 제품은 선택 단계로 고려해요.",
      ],
    },
    sources: ["basics", "price"],
  },
];
