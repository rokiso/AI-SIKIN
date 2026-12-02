import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const width of [320, 1280]) {
  test(`permanent notices remain readable on core routes at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 960 });
    for (const [path, additional] of [
      ["/diagnostic", "의학적 진료·진단·처방이 아닌"],
      ["/catalog/procedures", "소개·알선·유인하지 않으며"],
      ["/catalog/products", "질병의 예방·치료 효과가 아닌"],
    ]) {
      await page.goto(path);
      const notice = page.locator('main aside[aria-label="진단 전 안내"]').first();
      await expect(notice).toBeVisible();
      await expect(notice).toContainText("일상적인 피부 관리 참고용 큐레이션 가이드");
      await expect(notice).toContainText(additional);
      await expect(notice.locator("button, details, input")).toHaveCount(0);
      expect(await notice.getAttribute("aria-hidden")).toBeNull();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const violations = (
        await new AxeBuilder({ page })
          .include('main aside[aria-label="진단 전 안내"]')
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations;
      expect(violations).toEqual([]);
      await notice.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath(`notice-${path.replaceAll("/", "-")}-${width}.png`),
      });
    }
  });
}
