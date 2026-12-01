export const sunGuideCheckedOn = "2026-12-02";
export const sunGuideSources = {
  mfds: {
    organization: "식품의약품안전처",
    title: "여름철 ‘자외선차단제’ 올바르게 사용하세요",
    url: "https://www.mfds.go.kr/brd/m_99/view.do?seq=50049",
    documentUrl:
      "https://www.mfds.go.kr/brd/m_99/down.do?brd_id=ntc0021&seq=50049&data_tp=A&file_seq=2",
    scope: "2026년 6월 5일 보도자료와 첨부 PDF · 국내 SPF·PA·내수성 표시, 사용 방법과 주의사항",
  },
  aad: {
    organization: "미국피부과학회(AAD)",
    title: "자외선차단제 FAQ (Sunscreen FAQs)",
    url: "https://www.aad.org/media/stats-sunscreen",
    documentUrl: null,
    scope: "미국 학회의 일반 안내 · 야외 덧바르기, 창유리와 UVA, 모자·옷·그늘 활용",
  },
  fda: {
    organization: "미국 식품의약국(FDA)",
    title: "Sunscreen: How to Help Protect Your Skin from the Sun",
    url: "https://www.fda.gov/drugs/understanding-over-counter-medicines/sunscreen-how-help-protect-your-skin-sun",
    documentUrl: null,
    scope: "미국 제품 표시·사용 안내 · SPF와 시간의 차이, Broad Spectrum, 내수성과 사용법 확인",
  },
} as const;
export type SunSourceId = keyof typeof sunGuideSources;
export const sunGuideLabels: ReadonlyArray<{
  id: string;
  title: string;
  summary: string;
  paragraphs: readonly string[];
  sources: readonly SunSourceId[];
}> = [
  {
    id: "spf",
    title: "SPF · 주로 UVB 차단 효과를 나타내는 지수",
    summary: "피부를 붉게 만드는 자외선B(UVB)에 대한 차단 효과를 시험해 표시한 값이에요.",
    paragraphs: [
      "숫자가 높으면 시험 조건에서 UVB 차단 수준이 높다는 뜻이에요. 숫자에 비례해 차단 효과가 늘거나, 내 피부에서 그만큼 더 오래 안전하다는 뜻은 아니에요.",
      "예를 들어 SPF를 ‘밖에 있어도 되는 시간’으로 곱셈하지 않아요. SPF만으로 UVA 보호까지 모두 알 수는 없으니 PA나 해당 국가의 UVA 보호 표시도 함께 살펴봐요.",
    ],
    sources: ["mfds", "fda"],
  },
  {
    id: "pa",
    title: "PA · UVA 차단 효과를 나타내는 등급",
    summary: "자외선A(UVA)에 대한 차단 효과의 정도를 나타내요.",
    paragraphs: [
      "국내 표시는 PA+, PA++, PA+++, PA++++로 구분해요. ‘+’가 많을수록 UVA 차단 등급이 높아요. 개인의 안전한 노출 시간이나 자극이 없다는 보장은 아니에요.",
      "국가에 따라 표시 체계가 달라요. 미국 제품의 Broad Spectrum은 UVA·UVB 양쪽 보호를 뜻하며, 여기서 이를 특정 PA 등급으로 환산하지 않아요.",
    ],
    sources: ["mfds", "fda"],
  },
  {
    id: "water",
    title: "내수성 · 물에 닿는 시험 조건을 확인한 표시",
    summary: "국내 제품의 ‘내수성’·‘지속내수성’, 해외 제품의 Water Resistant 같은 표시를 살펴봐요.",
    paragraphs: [
      "내수성은 물이나 땀에도 절대 지워지지 않는 ‘완전 방수’나 하루 종일 보호한다는 뜻이 아니에요. 물놀이·땀을 흘린 뒤에는 제품의 덧바르는 안내를 확인해요.",
      "국가마다 시험 조건과 표시가 다를 수 있어요. 내수성 문구만 보고 모든 제품에 같은 지속 시간을 적용하지 말고, 실제 제품의 사용법과 재도포 안내를 읽어봐요.",
    ],
    sources: ["mfds", "fda"],
  },
];
export const sunGuideSituations: ReadonlyArray<{
  id: string;
  title: string;
  intro: string;
  checks: readonly string[];
  sources: readonly SunSourceId[];
}> = [
  {
    id: "indoors",
    title: "실내에 머무는 날",
    intro: "실내라는 말만으로 노출이 없거나, 무조건 같은 횟수로 덧발라야 한다고 정하지 않아요.",
    checks: [
      "햇빛이 닿는 창가에 있는지, 차로 이동하는지, 중간에 밖에 나갈 계획이 있는지 살펴봐요. UVA는 창유리를 통과할 수 있어요.",
      "햇빛이 닿는 자리와 그늘진 자리를 살펴보고, 외출할 때는 노출되는 부위와 제품 사용 안내를 함께 확인해요. 실내 위치만으로 개인별 차단량이나 덧바를 시간을 계산하지 않아요.",
    ],
    sources: ["mfds", "aad"],
  },
  {
    id: "outdoors",
    title: "외출하는 날",
    intro: "바르는 제품에만 의존하지 않고 노출을 줄이는 방법을 함께 살펴봐요.",
    checks: [
      "얼굴뿐 아니라 귀·목 등 옷으로 덮이지 않는 부위도 놓치지 않았는지 제품의 사용 부위와 방법을 확인해요. 흐리거나 겨울이라고 자외선 노출이 없는 것은 아니에요.",
      "그늘을 찾고 챙이 넓은 모자, 긴소매 옷, 자외선 차단용 선글라스를 함께 활용해요. 모자나 그늘 하나로 자외선 노출이 완전히 없어지는 것은 아니에요.",
      "야외 덧바르기는 아래의 일반 안내와 실제 제품 표시를 함께 확인해요. 높은 SPF라고 덧바르기를 생략하거나 오래 머물러도 안전하다고 판단하지 않아요.",
    ],
    sources: ["mfds", "aad", "fda"],
  },
  {
    id: "exercise",
    title: "운동·물놀이하는 날",
    intro: "물이나 땀으로 제품이 지워질 수 있는 상황인지 먼저 살펴봐요.",
    checks: [
      "내수성 표시와 물놀이·땀을 흘린 뒤의 재도포 안내를 확인해요. 내수성 제품도 다시 바를 필요가 없어지는 것은 아니에요.",
      "가능할 때 그늘에서 쉬고 활동에 맞는 옷과 모자를 함께 활용해요. 자외선차단제 용기도 과도한 열과 직사광선에 오래 두지 않도록 제품 보관 안내를 확인해요.",
    ],
    sources: ["mfds", "aad", "fda"],
  },
];
