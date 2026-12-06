import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const width of [320, 430, 1280]) {
  test(`public guide keyboard tabs, deep links, copy fallback and layout at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 950 });
    const writes: string[] = [];
    page.on("request", (request) => {
      if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) writes.push(request.url());
    });
    const response = await page.goto("/guide/consumer-protection?tab=procedures");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "환불·분쟁 도움말" })).toBeVisible();
    const role = page.getByRole("complementary", { name: "플랫폼 역할과 책임 안내" });
    await expect(role).toBeVisible();
    await expect(role).toContainText("법정 책임을 일괄 배제하는 뜻도 아닙니다");
    const panel = page.getByRole("tabpanel");
    await expect(panel.getByRole("list").first().getByRole("listitem")).toHaveCount(4);
    await expect(
      page.getByRole("link", { name: /한국의료분쟁조정중재원 전화 1670-2545/ }),
    ).toHaveAttribute("href", "tel:1670-2545");
    await page.getByRole("tab", { name: "시술 후 이상 반응" }).focus();
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "화장품 환불" })).toBeFocused();
    await expect(page.getByRole("tab", { name: "화장품 환불" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page).toHaveURL(/tab=cosmetics/);
    await page.locator("summary").filter({ hasText: "판매처별로 무엇을 확인하나요?" }).click();
    await expect(panel).toContainText("모든 판매처의 공통 기준으로 적용하지 않아요");
    await expect(panel.getByRole("heading", { name: "H&B 매장 · 올리브영 등" })).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            throw new Error("test-only-denied");
          },
        },
      });
    });
    await page.getByRole("button", { name: "필수 증빙 서류 체크리스트 복사" }).click();
    const field = page.getByRole("textbox", { name: "직접 복사할 증빙 체크리스트" });
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(/제품·포장·제조번호/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    for (const link of await page.locator('main a[target="_blank"]').all()) {
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(new URL((await link.getAttribute("href"))!).protocol).toBe("https:");
    }
    const tooSmall = await page
      .locator("main a, main button, main summary, main textarea")
      .evaluateAll((nodes) =>
        nodes
          .filter((node) => node.checkVisibility())
          .filter((node) => {
            const b = node.getBoundingClientRect();
            return b.width < 44 || b.height < 44;
          })
          .map((node) => node.tagName),
      );
    expect(tooSmall).toEqual([]);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({ path: info.outputPath(`consumer-help-${width}.png`), fullPage: true });
    expect(writes).toEqual([]);
    await page.goto("/guide/consumer-protection?tab=unknown");
    await expect(page.getByRole("tab", { name: "화장품 환불" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
}
test("successful clipboard feedback and list/detail entry preserve the requested topic", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as unknown as { copiedEvidence: string }).copiedEvidence = text;
        },
      },
    }),
  );
  await page.goto("/catalog/products");
  await page.getByRole("link", { name: "제품 문제·트러블 환불 안내", exact: true }).click();
  await expect(page.getByRole("tab", { name: "화장품 환불" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("button", { name: "필수 증빙 서류 체크리스트 복사" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "체크리스트가 클립보드에 복사되었습니다" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { copiedEvidence: string }).copiedEvidence),
  ).toContain("구매처·주문번호");
  await page.goto("/catalog/procedures");
  await page.getByRole("link", { name: "시술 후 이상 반응·분쟁 도움말", exact: true }).click();
  await expect(page.getByRole("tab", { name: "시술 후 이상 반응" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
