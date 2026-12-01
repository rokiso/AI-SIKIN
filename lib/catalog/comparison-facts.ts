import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  beneficialIngredientDefinitions,
  ingredientMatches,
  parseFullIngredients,
  type IngredientRule,
} from "./ingredient-rules";
import {
  ingredientReviewSchema,
  reviewedDescriptionSchema,
  reviewedOfferSchema,
  type ComparisonProduct,
  type InformationSource,
} from "./comparison-types";

export function ingredientFingerprint(product: {
  fullIngredients: string;
  keyIngredients: string[];
}) {
  return createHash("sha256")
    .update(JSON.stringify([product.fullIngredients, product.keyIngredients]))
    .digest("hex");
}
export function reviewedComparisonFacts(
  product: { fullIngredients: string; keyIngredients: string[]; comparisonFacts: unknown },
  rules: IngredientRule[],
): Pick<ComparisonProduct, "offer" | "moisture" | "texture" | "ingredients"> {
  const parsed = z.record(z.string(), z.unknown()).safeParse(product.comparisonFacts);
  const fields = parsed.success ? parsed.data : {};
  const offer = reviewedOfferSchema.safeParse(fields.offer),
    moisture = reviewedDescriptionSchema.safeParse(fields.moisture),
    texture = reviewedDescriptionSchema.safeParse(fields.texture),
    review = ingredientReviewSchema.safeParse(fields.ingredients);
  let ingredients: ComparisonProduct["ingredients"] = null;
  if (
    review.success &&
    review.data.fingerprint === ingredientFingerprint(product) &&
    product.fullIngredients.trim() &&
    product.fullIngredients.length <= 64000
  ) {
    const full = parseFullIngredients(product.fullIngredients);
    if (full.length <= 1000)
      ingredients = {
        names: product.keyIngredients.filter((name) => {
          const aliases = [
            ...beneficialIngredientDefinitions.map((item) => [item.nameKo, ...item.aliases]),
            ...rules.map((rule) => [rule.standardName, rule.inciName ?? "", ...rule.aliases]),
          ].find((group) => ingredientMatches(name, group)) ?? [name];
          return full.some((label) => ingredientMatches(label, aliases));
        }),
        cautions: rules
          .filter((rule) =>
            full.some((label) =>
              ingredientMatches(label, [rule.standardName, rule.inciName ?? "", ...rule.aliases]),
            ),
          )
          .map((rule) => ({ name: rule.standardName, reason: rule.reasonKo })),
        source: review.data.source,
      };
  }
  return {
    offer: offer.success ? offer.data : null,
    moisture: moisture.success ? moisture.data : null,
    texture: texture.success ? texture.data : null,
    ingredients,
  };
}
export function ingredientReview(
  product: { fullIngredients: string; keyIngredients: string[] },
  source: InformationSource,
) {
  return ingredientReviewSchema.parse({ fingerprint: ingredientFingerprint(product), source });
}
