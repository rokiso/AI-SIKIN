import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { z } from "zod";
test.use({ trace: "off" });
test.describe.configure({ mode: "serial", timeout: 60000 });
const fixturePath = `/tmp/sikin-catalog-fixture-${randomUUID()}.json`;
const fixtureSchema = z.object({
  token: z.string(),
  reportId: z.string(),
  primaryId: z.string(),
  secondaryId: z.string(),
});
let fixture: z.infer<typeof fixtureSchema>;
function command(action: string): unknown {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "tests/fixtures/catalog-data.ts",
        action,
        fixturePath,
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15000 },
    ),
  ) as unknown;
}
test.beforeAll(() => {
  fixture = fixtureSchema.parse(command("initialize"));
});
test.afterAll(() => {
  if (fixture) command("cleanup");
});
test.beforeEach(async ({ context, baseURL }) => {
  command("restore");
  command("comparison");
  if (!baseURL) throw new Error("Local URL required");
  await context.addCookies([
    {
      name: "app_session_token",
      value: fixture.token,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  // Earlier suites can warm the deliberate 30s catalog cache before these
  // synthetic products exist. Wait for this owner's actual fixture IDs.
  await expect
    .poll(
      async () => {
        const response = await context.request.get(
          `/api/v1/catalog/products/recommendations?reportId=${fixture.reportId}`,
        );
        const body = await response.text();
        return (
          response.ok() && body.includes(fixture.primaryId) && body.includes(fixture.secondaryId)
        );
      },
      { timeout: 35000, intervals: [1000, 2000, 3000] },
    )
    .toBe(true);
});
for (const width of [320, 1280])
  test(`reviewed real-data comparison keeps sources, details and safe purchase at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 960 });
    await page.goto(`/catalog/products?reportId=${fixture.reportId}`);
    await page.getByRole("tab", { name: "토너", exact: true }).click();
    await expect(page.locator("article")).toHaveCount(2);
    for (const card of await page.locator("article").all())
      await card.getByRole("button", { name: /비교에 추가/ }).click();
    await page.getByRole("link", { name: "선택 상품 비교 열기 (2)" }).click();
    await expect(page.getByRole("radio")).toHaveCount(2);
    await expect(page.getByText("15,000원", { exact: true })).toBeVisible();
    await expect(page.getByText("1mL당 약 150원", { exact: true })).toBeVisible();
    await expect(page.getByText("검토 자료의 묽은 액상 제형 표기", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /로컬 비교 시험 자료/ })).toHaveAttribute(
      "href",
      "https://shop.example.com/test-only-information",
    );
    await expect(page.getByText(/2026.*1.*1/)).toBeVisible();
    await expect(page.getByText("확인 필요", { exact: true })).toHaveCount(1);
    await page.getByRole("radio").last().check();
    await expect(page.getByText("24,000원", { exact: true })).toBeVisible();
    await expect(page.getByText("1mL당 약 160원", { exact: true })).toBeVisible();
    await expect(page.getByText("확인 필요", { exact: true })).toHaveCount(2);
    await page.getByRole("button", { name: "기존 상품 상세·전성분 보기" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.locator("article").evaluate((node) => node.scrollIntoView({ block: "start" }));
    await page.screenshot({ path: info.outputPath(`compare-reviewed-${width}.png`) });
    await page.route("https://shop.example.com/**", (route) =>
      route.fulfill({ contentType: "text/html; charset=utf-8", body: "<h1>로컬 모의 판매처</h1>" }),
    );
    await page.getByRole("link", { name: "구매처 확인", exact: true }).click();
    await expect(page.getByRole("heading", { name: "로컬 모의 판매처" })).toBeVisible();
  });
test("rechecking a comparison after logout never reveals a saved report's products", async ({
  page,
  context,
}) => {
  const url = `/catalog/products/compare?reportId=${fixture.reportId}&ids=${fixture.primaryId},${fixture.secondaryId}`;
  await page.goto(`/catalog/products?reportId=${fixture.reportId}`);
  await expect(page.locator("article")).toHaveCount(8);
  await page.goto(url);
  await expect(page.getByRole("radio")).toHaveCount(2);
  await context.clearCookies();
  await page.goto(url);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page.getByText("15,000원", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("radio")).toHaveCount(0);
});
