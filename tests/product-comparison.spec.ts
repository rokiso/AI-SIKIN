import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const width of [320, 1280]) {
  test(`sample comparison selects same-kind products, switches fields and clears at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 960 });
    const writes: string[] = [];
    page.on("request", (request) => {
      if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) writes.push(request.url());
    });
    await page.goto("/catalog/products");
    await page.getByRole("tab", { name: "토너", exact: true }).click();
    const cards = page.locator("article");
    await expect(cards).toHaveCount(2);
    await cards
      .first()
      .getByRole("button", { name: /비교에 추가/ })
      .click();
    await cards
      .last()
      .getByRole("button", { name: /비교에 추가/ })
      .click();
    await expect(page.getByRole("heading", { name: /화장품 비교 · 2\/3개 선택/ })).toBeVisible();
    await page.getByRole("tab", { name: "크림", exact: true }).click();
    await page
      .locator("article")
      .first()
      .getByRole("button", { name: /비교에 추가/ })
      .click();
    await expect(page.getByRole("status").filter({ hasText: "같은 종류끼리" })).toBeVisible();
    await page.getByRole("link", { name: "선택 상품 비교 열기 (2)", exact: true }).click();
    await expect(page).toHaveTitle("화장품 비교 | MIRUVIA");
    await expect(page.getByText(/샘플 · 가상 상품 비교예요/)).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(2);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: info.outputPath(`compare-controls-${width}.png`) });
    await expect(page.getByRole("link", { name: "구매처 확인", exact: true })).toHaveCount(0);
    await page.getByRole("radio").first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio").last()).toBeChecked();
    await expect(page.getByRole("radio").last()).toBeFocused();
    await page.getByRole("combobox", { name: "비교 항목", exact: true }).selectOption("feel");
    await expect(page.getByText("출처에 적힌 보습감", { exact: true })).toBeVisible();
    await expect(page.getByText("확인 필요", { exact: true })).toHaveCount(2);
    await expect(page.getByText("가상 주요 성분 태그 예시", { exact: true })).toHaveCount(0);
    await page.locator("summary").filter({ hasText: "차이는 이렇게 읽어봐요" }).focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByText(/비싼 가격이나 높은 함량만으로 우승 제품을 정하지 않아요/),
    ).toBeVisible();
    await page.getByRole("button", { name: "기존 상품 상세·전성분 보기" }).click();
    await expect(page.getByRole("dialog")).toContainText("쇼핑 화면 체험용 가상 상품입니다");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "기존 상품 상세·전성분 보기" })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    const small = await page
      .locator(
        'main a, main button, main summary, main select, main label:has(input[type="radio"])',
      )
      .evaluateAll((nodes) =>
        nodes.flatMap((node) => {
          if (!node.getClientRects().length) return [];
          const box = node.getBoundingClientRect();
          return box.width < 44 || box.height < 44 ? [node.textContent] : [];
        }),
      );
    expect(small).toEqual([]);
    await page.locator("article").evaluate((node) => node.scrollIntoView({ block: "start" }));
    await page.screenshot({ path: info.outputPath(`compare-sample-${width}.png`) });
    await page.getByRole("button", { name: "이 상품 비교 해제" }).click();
    await expect(page.getByRole("radio")).toHaveCount(1);
    await expect(page.getByRole("radio")).toBeFocused();
    await page.getByRole("button", { name: "비교 선택 모두 해제" }).click();
    await expect(page.getByRole("heading", { name: "아직 비교할 상품이 없어요" })).toBeFocused();
    await expect(page).not.toHaveURL(/ids=/);
    await page.reload();
    await expect(page.getByRole("heading", { name: "아직 비교할 상품이 없어요" })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`compare-empty-${width}.png`) });
    expect(writes).toEqual([]);
  });
}

test("list selection can be removed explicitly and resets on sample-context changes", async ({
  page,
}) => {
  await page.goto("/catalog/products");
  await page.getByRole("tab", { name: "토너", exact: true }).click();
  await page
    .locator("article")
    .first()
    .getByRole("button", { name: /비교에 추가/ })
    .click();
  await page.getByRole("button", { name: /비교 선택 해제$/ }).click();
  await expect(page.getByRole("heading", { name: /화장품 비교 · 0\/3개 선택/ })).toBeVisible();
  await page
    .locator("article")
    .first()
    .getByRole("button", { name: /비교에 추가/ })
    .click();
  await page.locator("summary").filter({ hasText: "피부 조건 · 상세 필터" }).click();
  await page.getByRole("combobox", { name: "피부 특성", exact: true }).selectOption("COMBINATION");
  await expect(page.getByRole("heading", { name: /화장품 비교 · 0\/3개 선택/ })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "예시 조건이 바뀌어" })).toBeVisible();
});

test("empty and invalid or private comparison queries offer a safe recovery", async ({ page }) => {
  await page.goto("/catalog/products/compare");
  await expect(page.getByRole("heading", { name: "아직 비교할 상품이 없어요" })).toBeVisible();
  const id = "00000000-0000-4000-8000-000000000201";
  for (const query of [
    `demo=1&ids=${id},${id}`,
    `demo=1&ids=${[1, 2, 3, 4].map((n) => id.slice(0, -1) + n).join(",")}`,
    "demo=1&ids=not-an-id",
    `ids=${id}`,
  ]) {
    await page.goto(`/catalog/products/compare?${query}`);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("비교 조건을 확인");
  }
  await page.goto(`/catalog/products/compare?reportId=${id}&ids=${id}`);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.getByRole("link", { name: "상품 목록에서 다시 선택" }).click();
  await expect(page).toHaveURL(/\/catalog\/products$/);
});
