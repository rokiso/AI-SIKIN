import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const guide = "/catalog/products/sun-protection";
async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const small = await page
    .locator("main a, main button, main summary, main select, main input")
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.getClientRects().length)
        .filter((n) => {
          const b = n.getBoundingClientRect();
          return b.width < 44 || b.height < 44;
        })
        .map((n) => n.textContent),
    );
  expect(small).toEqual([]);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
}
for (const width of [320, 1280])
  test(`sun guide explains sourced labels and supports native keyboard situations at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 960 });
    const writes: string[] = [];
    const weather: string[] = [];
    page.on("request", (request) => {
      if (!["GET", "HEAD"].includes(request.method())) writes.push(new URL(request.url()).pathname);
      if (/open-meteo|openweathermap|uvindex|weatherapi/i.test(request.url()))
        weather.push(request.url());
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
        value: () => document.documentElement.setAttribute("data-location-requested", "yes"),
      });
    });
    await page.goto(guide);
    await expect(
      page.getByRole("heading", { name: "높은 숫자보다, 표시와 사용법을 함께", exact: true }),
    ).toBeVisible();
    await expect(page.locator("#sun-label-spf")).toContainText("UVB");
    await expect(page.locator("#sun-label-spf")).toContainText(
      "‘밖에 있어도 되는 시간’으로 곱셈하지 않아요",
    );
    await expect(page.locator("#sun-label-pa")).toContainText("PA+, PA++, PA+++, PA++++");
    await expect(page.locator("#sun-label-water")).toContainText(
      "‘완전 방수’나 하루 종일 보호한다는 뜻이 아니에요",
    );
    await layout(page);
    await page.screenshot({ path: info.outputPath(`sun-guide-entry-${width}.png`) });
    await page.getByRole("link", { name: "상황별 살펴보기", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#sun-situations")).toBeFocused();
    for (const title of ["실내에 머무는 날", "외출하는 날", "운동·물놀이하는 날"]) {
      const details = page
        .locator("details")
        .filter({ has: page.locator("summary").filter({ hasText: title }) });
      await details.locator("summary").focus();
      await page.keyboard.press("Space");
      await expect(details).toHaveAttribute("open", "");
    }
    await expect(page.locator("details").filter({ hasText: "실내에 머무는 날" })).toContainText(
      "UVA는 창유리를 통과할 수 있어요",
    );
    await expect(page.locator("#sun-directions")).toContainText("야외에서 약 2시간마다");
    await expect(page.locator("#sun-directions")).toContainText(
      "개인별 타이머나 보호 보장이 아니에요",
    );
    await layout(page);
    await page.locator("#sun-situations").scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`sun-guide-situations-${width}.png`) });
    await page.getByRole("link", { name: "식품의약품안전처 근거", exact: true }).first().click();
    await expect(page.locator("#sun-source-mfds")).toBeFocused();
    await expect(page.locator("#sun-sources time[datetime='2026-12-02']")).toHaveCount(3);
    const expected = [
      ["식품의약품안전처 원문 보기 · 새 창", "https://www.mfds.go.kr/brd/m_99/view.do?seq=50049"],
      ["미국피부과학회(AAD) 원문 보기 · 새 창", "https://www.aad.org/media/stats-sunscreen"],
      [
        "미국 식품의약국(FDA) 원문 보기 · 새 창",
        "https://www.fda.gov/drugs/understanding-over-counter-medicines/sunscreen-how-help-protect-your-skin-sun",
      ],
    ] as const;
    for (const [name, url] of expected) {
      const link = page.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", url);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    await expect(
      page.getByRole("link", { name: "식약처 첨부 PDF 보기 · 새 창", exact: true }),
    ).toHaveAttribute("href", /file_seq=2/);
    await page.screenshot({ path: info.outputPath(`sun-guide-sources-${width}.png`) });
    expect(writes).toEqual([]);
    expect(weather).toEqual([]);
    await expect(page.locator("html")).not.toHaveAttribute("data-location-requested", "yes");
  });
for (const path of ["/", "/catalog/products/guide"])
  test(`sun protection guide is linked from ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole("link", { name: /자외선 차단 가이드/ }).click();
    await expect(page).toHaveURL(new RegExp(`${guide}$`));
    await expect(
      page.getByRole("heading", { name: "높은 숫자보다, 표시와 사용법을 함께", exact: true }),
    ).toBeVisible();
  });
test("sun-care tab keeps the guide reachable with no matching products and preserves sample labeling", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 960 });
  await page.goto("/catalog/products");
  await expect(page.getByText("가상 상품", { exact: false }).first()).toBeVisible();
  await page.getByRole("tab", { name: "전체", exact: true }).focus();
  await page.keyboard.press("End");
  const tab = page.getByRole("tab", { name: "선케어", exact: true });
  await expect(tab).toBeFocused();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("article")).toHaveCount(2);
  const link = page.getByRole("link", { name: "SPF·PA·사용법 · 자외선 차단 가이드", exact: true });
  await expect(link).toBeVisible();
  await page.getByLabel("상품·브랜드·성분 검색", { exact: true }).fill("일치하지않는상품확인");
  await expect(page.locator("article")).toHaveCount(0);
  await expect(link).toBeVisible();
  await layout(page);
  await link.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("sun-guide-empty-list-320.png") });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${guide}$`));
});
