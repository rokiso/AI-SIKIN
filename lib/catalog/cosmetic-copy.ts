import type { ProductView } from "./types";
import { sanitizeCosmeticCopy } from "@/lib/shared/cosmeticComplianceFilter";

export function sanitizeProductCopy(
  product: ProductView,
  sanitize: (text: string) => string = (text) => sanitizeCosmeticCopy(text).sanitizedText,
): ProductView {
  return {
    ...product,
    brandName: sanitize(product.brandName),
    productName: sanitize(product.productName),
    recommendationReason: sanitize(product.recommendationReason),
    keyIngredients: product.keyIngredients.filter((name) => sanitize(name) === name),
  };
}
