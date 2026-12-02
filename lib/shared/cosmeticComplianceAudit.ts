import "server-only";
import { randomUUID } from "node:crypto";
import { sanitizeCosmeticCopy } from "./cosmeticComplianceFilter";

export function auditedCosmeticCopy(
  text: string,
  source: "catalog.product" | "diagnostic.report",
): string {
  const result = sanitizeCosmeticCopy(text);
  if (result.hadProhibitedTerms) {
    console.warn("[cosmetic-compliance] Promotional copy withheld", {
      correlationId: randomUUID(),
      source,
      matchedPatterns: result.matchedTerms,
    });
  }
  return result.sanitizedText;
}
