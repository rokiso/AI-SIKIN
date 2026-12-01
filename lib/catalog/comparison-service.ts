import "server-only";
import { getPrisma } from "@/lib/prisma";
import { AuthError } from "@/lib/auth/response";
import { isCatalogPreviewOnly } from "@/lib/server-env";
import type { VerifiedIdentity } from "@/lib/session/identity-types";
import { authorizedReport, projectCatalogProduct } from "./curationService";
import { getShopDemo } from "./shop-demo";
import { categories } from "./types";
import { getIngredientRules } from "./ingredient-repository";
import {
  comparisonQuerySchema,
  type ComparisonData,
  type ComparisonQuery,
  type ComparisonProduct,
} from "./comparison-types";
import { reviewedComparisonFacts } from "./comparison-facts";

function sameCategory(products: ComparisonProduct[]) {
  if (new Set(products.map((item) => item.category)).size > 1)
    throw new AuthError(
      400,
      "MIXED_COMPARISON",
      "같은 종류의 상품끼리 선택해 주세요. 목록에서 비교 선택을 다시 정리할 수 있어요.",
    );
}
export async function getProductComparison(
  input: ComparisonQuery,
  identity: VerifiedIdentity,
): Promise<ComparisonData> {
  // Revalidate at the server boundary even when the caller is a Server Component.
  const parsed = comparisonQuerySchema.safeParse({ ...input, ids: input.ids.join(",") });
  if (!parsed.success)
    throw new AuthError(
      400,
      "INVALID_COMPARISON",
      "같은 종류의 상품을 중복 없이 최대 3개 골라 주세요.",
    );
  const query = parsed.data;
  if (query.demo) {
    const catalog = getShopDemo(query.type ?? "DSNW", query.skinType);
    const pool: ComparisonProduct[] = catalog.categories.flatMap((entry) =>
      [entry.primaryProduct, entry.secondaryProduct].flatMap((product, index) =>
        product
          ? [
              {
                product,
                category: entry.category,
                categoryName: entry.categoryNameKo,
                secondary: index === 1,
                ingredients: { names: product.keyIngredients, cautions: [], source: null },
                offer: null,
                moisture: null,
                texture: null,
              },
            ]
          : [],
      ),
    );
    const products = query.ids.map((id) => {
      const product = pool.find((item) => item.product.id === id);
      if (!product)
        throw new AuthError(
          404,
          "PRODUCT_NOT_FOUND",
          "이 샘플 구성에 없는 상품이에요. 목록에서 다시 선택해 주세요.",
        );
      return product;
    });
    sameCategory(products);
    return { products, demo: true, baumannType: catalog.baumannType };
  }
  if (query.ids.length && isCatalogPreviewOnly())
    throw new AuthError(
      404,
      "PRODUCT_NOT_FOUND",
      "지금은 샘플 쇼핑 화면이에요. 상품 목록에서 샘플을 다시 선택해 주세요.",
    );
  const report = query.reportId ? await authorizedReport(query.reportId, identity) : null;
  if (!query.ids.length)
    return {
      products: [],
      demo: false,
      baumannType: report?.baumannType ?? "DSNW",
      reportId: query.reportId,
    };
  if (!report)
    throw new AuthError(
      404,
      "REPORT_NOT_FOUND",
      "본인 리포트를 확인한 뒤 상품 목록에서 다시 선택해 주세요.",
    );
  const mappings = await getPrisma().productRecommendation.findMany({
    where: { reportId: report.id, productId: { in: query.ids }, product: { isActive: true } },
    include: { product: true },
  });
  if (query.ids.some((id) => !mappings.some((item) => item.productId === id)))
    throw new AuthError(
      404,
      "PRODUCT_NOT_FOUND",
      "현재 본인 추천 목록에서 상품을 확인하지 못했어요. 목록에서 다시 선택해 주세요.",
    );
  const rules = await getIngredientRules();
  const products = query.ids.map((id) => {
    const mapping = mappings.find((item) => item.productId === id)!;
    const category = categories.find((item) => item.dbCategory === mapping.product.category)!;
    return {
      product: projectCatalogProduct(
        mapping.product,
        report.id,
        mapping.tier,
        mapping.recommendationReason,
      ),
      category: category.category,
      categoryName: category.categoryNameKo,
      secondary: mapping.tier === "SECONDARY",
      ...reviewedComparisonFacts(mapping.product, rules),
    };
  });
  sameCategory(products);
  return { products, demo: false, baumannType: report.baumannType, reportId: report.id };
}
