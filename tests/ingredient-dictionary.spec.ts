import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const path = "/catalog/products/ingredients";
for (const width of [320, 1280]) {
  test(`dictionary search, role filters, details and recovery at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const writes: string[] = [];
    const privateReads: string[] = [];
    page.on("request", (request) => {
      if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) writes.push(request.url());
      if (/\/api\/v1\/(diagnostics|catalog\/products\/[^/]+\/ingredients)/.test(request.url()))
        privateReads.push(request.url());
    });
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("화장품 성분 사전 | MIRUVIA");
    await expect(
      page.getByRole("heading", { name: "성분 이름, 쉽게 알아봐요", exact: true }),
    ).toBeVisible();
    const result = page.getByRole("status").filter({ hasText: /개 성분 ·/ });
    await expect(result).toHaveText("15개 성분 · 전체");
    const input = page.getByRole("searchbox", { name: "성분 이름 검색" });
    await input.fill(" pAnThEnOl ");
    await expect(result).toHaveText("1개 성분 · 전체");
    const card = page.getByRole("list", { name: "성분 검색 결과" }).getByRole("listitem");
    await card.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(
      card.getByRole("heading", { name: "어떤 역할인가요?", exact: true }),
    ).toBeVisible();
    await expect(
      card.getByRole("heading", { name: "어떤 상황에서 살펴볼까요?", exact: true }),
    ).toBeVisible();
    await expect(
      card.getByRole("heading", { name: "사용 시 무엇을 주의할까요?", exact: true }),
    ).toBeVisible();
    await expect(card).toContainText("함량이나 완제품의 효과를 알 수는 없어요");
    await page.getByRole("radio", { name: "보습", exact: true }).check();
    await expect(result).toHaveText("1개 성분 · 보습");
    await page.getByRole("radio", { name: "색소 관리", exact: true }).check();
    await expect(result).toHaveText("0개 성분 · 색소 관리");
    await expect(page.getByRole("heading", { name: "일치하는 성분이 없어요" })).toBeVisible();
    await page.getByRole("heading", { name: "일치하는 성분이 없어요" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`dictionary-empty-${width}.png`) });
    await page.getByRole("button", { name: "전체 성분 다시 보기" }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(result).toHaveText("15개 성분 · 전체");
    const allRole = page.getByRole("radio", { name: "전체", exact: true });
    await allRole.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "보습", exact: true })).toBeChecked();
    await expect(result).toHaveText("6개 성분 · 보습");
    await page.getByRole("button", { name: "검색·필터 초기화" }).click();
    for (const [query, expected] of [
      ["ＳＬＳ", "소듐라우릴설페이트"],
      ["Parfum", "향료"],
      ["판테놀", "판테놀"],
    ]) {
      await input.fill(query);
      await expect(result).toHaveText("1개 성분 · 전체");
      await expect(
        page.getByRole("list", { name: "성분 검색 결과" }).locator("summary"),
      ).toContainText(expected);
    }
    await page.getByRole("button", { name: "검색·필터 초기화" }).click();
    for (const role of ["보습", "진정", "피지·각질 관리", "색소 관리", "세정", "향·사용감"]) {
      await page.getByRole("radio", { name: role, exact: true }).check();
      await expect(result).not.toContainText("0개 성분");
    }
    await page.getByRole("button", { name: "검색·필터 초기화" }).click();
    await page.locator("summary").filter({ hasText: "세라마이드엔피" }).click();
    await expect(
      page.getByText(/사전에 없다는 이유만으로 효과가 없거나 위험한 성분이라는 뜻은 아니에요/),
    ).toBeVisible();
    await expect(
      page.getByText(/성분 하나만으로 제품 전체의 효과나 안전성을 단정할 수 없어요/),
    ).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "주요 메뉴" })
        .getByRole("link", { name: "화장품", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const undersized = await page
      .locator("main a, main button, main summary, main label:not([for])")
      .evaluateAll((elements) =>
        elements.flatMap((element) => {
          const box = element.getBoundingClientRect();
          if (!element.getClientRects().length) return [];
          return box.width < 44 || box.height < 44
            ? [{ text: element.textContent, width: box.width, height: box.height }]
            : [];
        }),
      );
    expect(undersized).toEqual([]);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: info.outputPath(`dictionary-start-${width}.png`) });
    await input.fill("Panthenol");
    await card.locator("summary").click();
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`dictionary-detail-${width}.png`) });
    expect(writes).toEqual([]);
    expect(privateReads).toEqual([]);
  });
}

for (const entry of ["/catalog/products", "/catalog/products/guide"]) {
  test(`public ingredient dictionary is reachable from ${entry}`, async ({ page }) => {
    await page.goto(entry);
    if (entry === "/catalog/products")
      await page.locator("summary").filter({ hasText: "화장품 가이드" }).click();
    await page.getByRole("link", { name: /화장품 성분 사전/ }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { name: "성분 이름, 쉽게 알아봐요" })).toBeVisible();
    await page.getByRole("button", { name: "이전 페이지로 이동" }).click();
    await expect(page).toHaveURL(new RegExp(`${entry}$`));
  });
}
