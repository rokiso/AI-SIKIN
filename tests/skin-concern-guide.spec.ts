import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const path = "/catalog/products/concerns";
const concerns = ["당김·건조함", "번들거림", "민감함·따가움", "잡티 고민", "탄력 고민"];
const steps = [
  "먼저 살펴볼 생활·사용 습관",
  "간단한 기본 관리",
  "추가 제품을 고려할 때",
  "피해야 할 과한 관리",
];

for (const width of [320, 1280]) {
  test(`concern guides support keyboard exploration and optional information at ${width}px`, async ({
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
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page).toHaveTitle("피부 고민별 관리 가이드 | MIRUVIA");
    await expect(page.getByRole("heading", { name: "고민이 생겼다면, 습관부터" })).toBeVisible();
    await expect(page.getByText(/피부 타입이나 질환을 진단하지 않고/)).toBeVisible();
    await expect(page.getByText(/따가움·붉어짐·가려움·통증이 심하거나 지속되거나/)).toBeVisible();
    await page.screenshot({ path: info.outputPath(`concerns-start-${width}.png`) });

    for (const name of concerns) {
      const guide = page
        .locator("details")
        .filter({ has: page.locator("summary").filter({ hasText: name }) });
      const summary = guide.locator("summary");
      await summary.focus();
      await expect(summary).toBeFocused();
      const focus = await summary.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const header = document.querySelector("header")?.getBoundingClientRect();
        const tabs = document.querySelector('nav[aria-label="주요 메뉴"]')?.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          aboveTabs: Boolean(tabs && bounds.bottom + 6 <= tabs.top),
          belowHeader: Boolean(header && bounds.top - 6 >= header.bottom),
          outlineWidth: Number.parseFloat(style.outlineWidth),
        };
      });
      expect(focus.aboveTabs).toBe(true);
      expect(focus.belowHeader).toBe(true);
      expect(focus.outlineWidth).toBeGreaterThanOrEqual(2);
      await page.keyboard.press("Enter");
      await expect(guide).toHaveAttribute("open", "");
      const headings = await guide.getByRole("heading", { level: 4 }).allTextContents();
      expect(headings.map((text) => text.replace(/^0[1-4]/, "").trim())).toEqual(steps);
      await expect(
        guide.getByRole("list", { name: `${name} 관리 순서` }).getByRole("listitem"),
      ).toHaveCount(4);
      // A concern must stay useful without opening any product or procedure link.
      await expect(guide.getByText(/기본|보습/).first()).toBeVisible();
    }
    await expect(page.locator("#sensitivity")).toContainText("처방한 의료진에게 먼저 문의");
    await expect(page.locator("#sensitivity")).toContainText(
      "불편함이 가라앉기 전에는 새 제품을 추가하지 않아요",
    );
    await expect(page.locator("#shine")).toContainText("보습을 모두 생략하기보다");
    await expect(page.locator("#elasticity")).toContainText(
      "화장품으로 모든 변화를 되돌릴 수는 없어요",
    );
    await expect(page.locator("#spots")).toContainText("원인을 모르거나 색·모양이 변하는 부위");
    for (const id of ["dryness", "shine", "sensitivity"])
      await expect(page.locator(`#${id}`).getByRole("link", { name: /시술 정보/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /시술 정보 선택해서 보기/ })).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const smallTargets = await page
      .locator("main a, main button, main summary")
      .evaluateAll((elements) =>
        elements.flatMap((element) => {
          if (!element.getClientRects().length) return [];
          const box = element.getBoundingClientRect();
          return box.width < 44 || box.height < 44 ? [element.textContent] : [];
        }),
      );
    expect(smallTargets).toEqual([]);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.locator("#sensitivity").scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`concerns-sensitive-${width}.png`) });
    // Native summaries can be closed by keyboard as well as opened.
    const summary = page.locator("#dryness summary");
    await summary.focus();
    await page.keyboard.press("Space");
    await expect(page.locator("#dryness")).not.toHaveAttribute("open", "");
    await page.keyboard.press("Enter");
    await page.getByRole("link", { name: "글리세린 역할·주의점 보기", exact: true }).click();
    await expect(page).toHaveURL(/\/catalog\/products\/ingredients#ingredient-/);
    const explanation = page.locator('[id="ingredient-글리세린"]');
    await expect(explanation).toBeVisible();
    await expect(explanation).toContainText("어떤 역할인가요?");
    await expect(explanation).toContainText("사용 시 무엇을 주의할까요?");
    await page.screenshot({ path: info.outputPath(`concerns-ingredient-${width}.png`) });

    await page.goto(path);
    await page.locator("#spots summary").click();
    await page.getByRole("link", { name: "색소·잡티 시술 정보 선택해서 보기" }).click();
    await expect(page).toHaveURL(/\/catalog\/procedures\?concern=PIGMENTATION$/);
    await expect(page.getByRole("button", { name: "색소·잡티", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(writes).toEqual([]);
    expect(privateReads).toEqual([]);
  });
}

for (const entry of ["/", "/catalog/products/guide"]) {
  test(`concern guide is reachable from ${entry}`, async ({ page }) => {
    await page.goto(entry);
    await page.getByRole("link", { name: /피부 고민별 관리 가이드/ }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator("summary")).toHaveCount(5);
    await page.getByRole("button", { name: "이전 페이지로 이동" }).click();
    await expect(page).toHaveURL(new RegExp(`${entry}$`));
  });
}
