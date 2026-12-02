import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const guide = "/catalog/products/factcheck";
const title = "한마디로 믿기 전에, 조건부터";
const claims = [
  ["natural", "천연과 순함", "천연 성분이면 무조건 순하다"],
  ["stinging", "따가움과 효과", "따가워야 효과가 있다"],
  ["price-concentration", "가격·함량과 품질", "비싸거나 성분 함량이 높으면 더 좋다"],
  ["mandatory-steps", "토너·앰플의 필요성", "토너·앰플은 반드시 써야 한다"],
] as const;

async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page.locator("main a, main summary").evaluateAll((nodes) =>
      nodes
        .filter((node) => node.getClientRects().length)
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width < 44 || rect.height < 44;
        })
        .map((node) => node.textContent),
    ),
  ).toEqual([]);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
}

for (const width of [320, 1280]) {
  test(`claims show evidence limits and keyboard disclosures at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 960 });
    const writes: string[] = [];
    page.on("request", (request) => {
      if (!["GET", "HEAD"].includes(request.method())) writes.push(new URL(request.url()).pathname);
    });
    await page.goto(guide);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.locator("#factcheck-scope-heading").locator("..")).toContainText(
      "근거가 부족하다는 말은 반대 주장이 입증됐다는 뜻이 아니에요",
    );
    await expect(page.locator("details[open]")).toHaveCount(0);
    await layout(page);
    await page.screenshot({ path: info.outputPath(`factcheck-entry-${width}.png`) });
    for (const [id, shortTitle, claim] of claims) {
      await page.getByRole("link", { name: shortTitle, exact: true }).focus();
      await page.keyboard.press("Enter");
      const details = page.locator(`#factcheck-${id}`);
      await expect(details).toBeFocused();
      await details.getByText(claim, { exact: true }).focus();
      await page.keyboard.press("Space");
      await expect(details).toHaveAttribute("open", "");
      for (const label of [
        "어떤 주장인지",
        "확인된 내용",
        "조건에 따라 달라지는 점",
        "내 제품에서 확인할 표시",
      ]) {
        await expect(details.locator("dt").filter({ hasText: label })).toBeVisible();
      }
      await expect(
        details.getByRole("group", { name: "이 주장의 근거", exact: true }),
      ).toBeVisible();
    }
    await expect(page.locator("details[open]")).toHaveCount(4);
    await expect(page.locator("#factcheck-natural")).toContainText(
      "합성 성분이 모두 순하다는 뜻도 아니에요",
    );
    await expect(page.locator("#factcheck-stinging")).toContainText("처방한 의료진에게 확인해요");
    await expect(page.locator("#factcheck-stinging")).toContainText(
      "따가움을 효과의 증거로 삼기 어려워요",
    );
    await expect(page.locator("#factcheck-price-concentration")).toContainText(
      "직접 비교한 근거가 없다면",
    );
    await expect(page.locator("#factcheck-mandatory-steps")).toContainText("직접 증거는 아니에요");
    await layout(page);
    await page.locator("#factcheck-price-concentration").scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`factcheck-expanded-${width}.png`) });
    await page
      .locator("#factcheck-natural")
      .getByRole("link", { name: /^근거 ·/ })
      .click();
    await expect(page.locator("#factcheck-source-origin")).toBeFocused();
    await expect(page.locator("#factcheck-sources time[datetime='2026-12-02']")).toHaveCount(5);
    const external = page.locator("#factcheck-sources a");
    await expect(external).toHaveCount(5);
    const urls = [
      "https://www.fda.gov/cosmetics/cosmetics-labeling-claims/organic-cosmetics",
      "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/maximize-anti-aging-products",
      "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/selecting-anti-aging-products",
      "https://www.fda.gov/cosmetics/cosmetic-ingredients/alpha-hydroxy-acids",
      "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/healthier-looking-skin",
    ];
    for (const [index, url] of urls.entries()) {
      await expect(external.nth(index)).toHaveAttribute("href", url);
      await expect(external.nth(index)).toHaveAttribute("target", "_blank");
      await expect(external.nth(index)).toHaveAttribute("rel", "noopener noreferrer");
    }
    await page.getByRole("link", { name: "출처 확인", exact: true }).click();
    await expect(page.locator("#factcheck-sources")).toBeFocused();
    await page.screenshot({ path: info.outputPath(`factcheck-sources-${width}.png`) });
    expect(writes).toEqual([]);
  });
}

const entries = [
  ["/catalog/products/ingredients", "화장품 성분 사전", "성분 이름, 쉽게 알아봐요"],
  ["/catalog/products/guide", "스킨케어 입문 가이드", "처음이라면, 기본부터"],
  ["/catalog/products/sun-protection", "자외선 차단 가이드", "높은 숫자보다, 표시와 사용법을 함께"],
] as const;
for (const [path, name, heading] of entries) {
  test(`existing guide ${path} has a working return connection`, async ({ page }) => {
    await page.goto(path);
    const inbound = page.getByRole("link", { name: "스킨케어 정보 팩트체크", exact: true });
    await inbound.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    const outbound = page
      .getByRole("navigation", { name: "팩트체크 다음 단계", exact: true })
      .getByRole("link", { name, exact: true });
    await expect(outbound).toHaveAttribute("href", path);
    await outbound.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  });
}
