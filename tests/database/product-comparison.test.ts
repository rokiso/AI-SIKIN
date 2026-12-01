import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPrisma } from "@/lib/prisma";
import { assertLocalDevelopmentDatabase } from "@/lib/database-development";
import { getDatabaseUrl } from "@/lib/server-env";
import { getProductComparison } from "@/lib/catalog/comparison-service";
import { ingredientReview } from "@/lib/catalog/comparison-facts";
import { getShopDemo } from "@/lib/catalog/shop-demo";
import {
  inspectProductManifest,
  importInactiveAffiliateProducts,
} from "@/lib/catalog/product-import";
import { affiliateManifestFixture } from "../fixtures/affiliate-products";
const db = getPrisma(),
  users: string[] = [],
  productIds: string[] = [];
const source = {
  label: "로컬 시험 자료",
  url: "https://seller.example.com/product",
  checkedAt: "2026-01-01T00:00:00Z",
};
beforeAll(() => assertLocalDevelopmentDatabase(getDatabaseUrl()));
beforeEach(() => vi.stubEnv("CATALOG_LIVE_ENABLED", "1"));
afterEach(async () => {
  await db.productRecommendation.deleteMany({ where: { productId: { in: productIds } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.product.deleteMany({ where: { id: { in: productIds } } });
  users.length = 0;
  productIds.length = 0;
  vi.unstubAllEnvs();
});
afterAll(() => db.$disconnect());
async function fixture() {
  const owner = await db.user.create({ data: { nickname: "비교 검증" } });
  users.push(owner.id);
  const session = await db.diagnosticSession.create({
    data: {
      userId: owner.id,
      status: "COMPLETED",
      surveyAnswers: [],
      axisScores: {},
      report: {
        create: {
          baumannType: "DSNW",
          oilinessScore: 20,
          sensitivityScore: 60,
          pigmentationScore: 40,
          elasticityScore: 40,
          summaryText: "시험용",
          recommendedIngredients: [],
          cautionIngredients: [],
          aiAuditMetadata: {},
        },
      },
    },
    include: { report: true },
  });
  const content = { fullIngredients: "정제수, Panthenol, Fragrance", keyIngredients: ["판테놀"] };
  for (const [index, category] of (["TONER", "TONER", "CREAM"] as const).entries()) {
    const row = await db.product.create({
      data: {
        ...content,
        brandName: "시험 브랜드",
        productName: `비교 시험 ${index}`,
        category,
        ingredients: ["판테놀"],
        suitableBaumannTypes: ["DSNW"],
        isActive: true,
        affiliateBaseUrl: `https://shop.example.com/${randomUUID()}`,
        comparisonFacts:
          index === 0
            ? {
                ingredients: ingredientReview(content, source),
                offer: { priceKrw: 15000, amount: 100, unit: "mL", packageNote: "한 병", source },
              }
            : undefined,
      },
    });
    productIds.push(row.id);
    await db.productRecommendation.create({
      data: {
        reportId: session.report!.id,
        productId: row.id,
        category,
        tier: index === 1 ? "SECONDARY" : "PRIMARY",
        recommendationReason: "기존 추천",
        targetIngredients: [],
      },
    });
  }
  return {
    identity: {
      kind: "member" as const,
      userId: owner.id,
      nickname: owner.nickname,
      role: "USER" as const,
      guestDeviceId: null,
    },
    reportId: session.report!.id,
  };
}
describe("comparison data ownership and evidence", () => {
  it("preserves selected order, source facts, general caution rules and safe existing purchase paths", async () => {
    vi.stubEnv("CATALOG_AFFILIATE_HOSTS", "shop.example.com");
    const f = await fixture();
    const data = await getProductComparison(
      { ids: [productIds[1], productIds[0]], reportId: f.reportId },
      f.identity,
    );
    expect(data.products.map((item) => item.product.id)).toEqual([productIds[1], productIds[0]]);
    expect(data.products[0].offer).toBeNull();
    expect(data.products[1].offer?.source).toEqual(source);
    expect(data.products[1].ingredients?.cautions.some((item) => item.name === "향료")).toBe(true);
    expect(data.products[1].product.redirectPath).toContain("/api/v1/catalog/redirect?");
    expect(data.products[1].moisture).toBeNull();
  });
  it("reauthorizes report ownership and never falls back to samples for foreign or missing reports", async () => {
    const f = await fixture(),
      other = await db.user.create({ data: { nickname: "다른 계정" } });
    users.push(other.id);
    for (const identity of [{ kind: "anonymous" as const }, { ...f.identity, userId: other.id }])
      await expect(
        getProductComparison({ ids: [productIds[0]], reportId: f.reportId }, identity),
      ).rejects.toMatchObject({ status: 404 });
    await expect(
      getProductComparison({ ids: [productIds[0]], reportId: randomUUID() }, f.identity),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getProductComparison({ ids: [productIds[0]], demo: "1" }, f.identity),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("rejects mixed kinds, duplicates, over-limit, unlisted and newly inactive products", async () => {
    const f = await fixture();
    for (const ids of [
      [productIds[0], productIds[2]],
      [productIds[0], productIds[0]],
      Array.from({ length: 4 }, () => randomUUID()),
    ])
      await expect(
        getProductComparison({ ids, reportId: f.reportId }, f.identity),
      ).rejects.toMatchObject({ status: 400 });
    await expect(
      getProductComparison({ ids: [randomUUID()], reportId: f.reportId }, f.identity),
    ).rejects.toMatchObject({ status: 404 });
    await db.product.update({ where: { id: productIds[0] }, data: { isActive: false } });
    await expect(
      getProductComparison({ ids: [productIds[0]], reportId: f.reportId }, f.identity),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("never displays stale ingredient evidence or uses link checks as evidence, and hides stockout purchase links", async () => {
    const f = await fixture();
    await db.product.update({
      where: { id: productIds[0] },
      data: {
        fullIngredients: "정제수, 글리세린",
        lastCheckedAt: new Date(),
        status: "OUT_OF_STOCK",
      },
    });
    const data = await getProductComparison(
      { ids: [productIds[0]], reportId: f.reportId },
      f.identity,
    );
    expect(data.products[0].ingredients).toBeNull();
    expect(data.products[0].product.redirectPath).toBeNull();
    expect(data.products[0].offer?.priceKrw).toBe(15000);
  });
  it("keeps sample mode fictional with no prices, source claims, texture guesses or purchase links", async () => {
    const catalog = getShopDemo("DSNW");
    const data = await getProductComparison(
      {
        ids: [catalog.categories[0].primaryProduct!.id, catalog.categories[0].secondaryProduct!.id],
        demo: "1",
        type: "DSNW",
      },
      { kind: "anonymous" },
    );
    expect(data.demo).toBe(true);
    expect(
      data.products.every(
        (item) =>
          !item.offer &&
          !item.moisture &&
          !item.texture &&
          !item.ingredients?.source &&
          !item.product.redirectPath,
      ),
    ).toBe(true);
    expect((await getProductComparison({ ids: [] }, { kind: "anonymous" })).products).toEqual([]);
    vi.stubEnv("CATALOG_LIVE_ENABLED", "0");
    await expect(
      getProductComparison({ ids: [randomUUID()], reportId: randomUUID() }, { kind: "anonymous" }),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("persists operator-reviewed optional facts through the existing inactive import without activating products", async () => {
    vi.stubEnv("AFFILIATE_PARTNER_ID", "fixture-issued-partner");
    vi.stubEnv("AFFILIATE_DEFAULT_PLATFORM", "FIXTURE_PLATFORM");
    vi.stubEnv("CATALOG_AFFILIATE_HOSTS", "seller.example.com");
    const fixture = affiliateManifestFixture();
    productIds.push(...fixture.products.map((item) => item.id));
    const manifest = {
      ...fixture,
      products: fixture.products.map((item, index) => ({
        ...item,
        ...(index === 0
          ? { comparison: { texture: { description: "검토 자료의 젤 제형 설명", source } } }
          : {}),
      })),
    };
    expect(inspectProductManifest(manifest).summary.readyForLocalImport).toBe(true);
    await importInactiveAffiliateProducts(db, manifest);
    const row = await db.product.findUniqueOrThrow({ where: { id: productIds[0] } });
    expect(row.isActive).toBe(false);
    expect(row.comparisonFacts).toHaveProperty("texture");
    await expect(importInactiveAffiliateProducts(db, manifest)).resolves.toMatchObject({
      createdInactive: 0,
      preservedExisting: 8,
    });
  });
});
