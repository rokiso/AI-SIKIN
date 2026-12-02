// Promotional copy only: explanatory disclaimers and medical/procedure education
// deliberately use these words in a different context and must not be rewritten.
const claims = [
  ["치료", /치\s*료/u],
  ["완치", /완\s*치/u],
  ["치유", /치\s*유/u],
  ["질병 예방", /질\s*병\s*예\s*방/u],
  ["의약품", /의\s*약\s*품/u],
  ["처방", /처\s*방/u],
  ["약효", /약\s*효(?!과)/u],
] as const;

export const PROHIBITED_COSMETIC_CLAIM_PATTERNS: readonly RegExp[] = claims.map(
  ([, pattern]) => pattern,
);
export const SAFE_COSMETIC_COPY = "제품 표시의 성분과 사용법을 확인해 주세요.";
export type CosmeticCopyResult = {
  sanitizedText: string;
  hadProhibitedTerms: boolean;
  // Controlled pattern names, never the input text or snippets of it.
  matchedTerms: string[];
};

export function sanitizeCosmeticCopy(text: unknown): CosmeticCopyResult {
  if (typeof text !== "string")
    return { sanitizedText: "", hadProhibitedTerms: false, matchedTerms: [] };
  try {
    if (text.length > 20_000)
      return {
        sanitizedText: SAFE_COSMETIC_COPY,
        hadProhibitedTerms: true,
        matchedTerms: ["INPUT_LIMIT"],
      };
    const normalized = text.normalize("NFKC").replace(/[\u200b-\u200d\u2060\ufeff]/gu, "");
    const matchedTerms = claims
      .filter(([, pattern]) => pattern.test(normalized))
      .map(([term]) => term);
    return {
      // Do not change “cures” into an invented cosmetic benefit. Reject the
      // whole promotional sentence and offer a neutral label-reading action.
      sanitizedText: matchedTerms.length ? SAFE_COSMETIC_COPY : text,
      hadProhibitedTerms: matchedTerms.length > 0,
      matchedTerms,
    };
  } catch {
    // An intentional fail-closed result; the server wrapper audits this code.
    return {
      sanitizedText: SAFE_COSMETIC_COPY,
      hadProhibitedTerms: true,
      matchedTerms: ["FILTER_ERROR"],
    };
  }
}

export function containsProhibitedCosmeticClaim(text: string): boolean {
  return sanitizeCosmeticCopy(text).hadProhibitedTerms;
}
