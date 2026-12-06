import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { z } from "zod";
test.use({
  trace: "off",
  // Match Next.js's canonical local origin, like the existing mutation suites.
  baseURL: async ({ baseURL }, provide) => {
    await provide(baseURL?.replace("127.0.0.1", "localhost"));
  },
});
test.describe.configure({ mode: "serial" });
const path = `/tmp/sikin-csat-${randomUUID()}.json`;
let fixture: { token: string; reportId: string };
function command(action: string): unknown {
  return JSON.parse(
    execFileSync(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "tests/fixtures/csat-data.ts", action, path],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15000 },
    ),
  ) as unknown;
}
test.beforeEach(async ({ context, baseURL }) => {
  fixture = z.object({ token: z.string(), reportId: z.uuid() }).parse(command("initialize"));
  await context.addCookies([
    {
      name: "app_session_token",
      value: fixture.token,
      url: baseURL!,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
});
test.afterEach(() => {
  if (fixture) command("cleanup");
});
for (const width of [320, 375, 1280])
  test(`CSAT ${width}px: accessible rating, optional feedback, successful persistence and no repeat`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: width === 320 ? "reduce" : "no-preference" });
    await page.goto("/mypage");
    const dialog = page.getByRole("dialog", { name: "미루비아가 도움이 됐나요?" });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("button", { name: "평가 제출하기" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "설문 다음에 하기" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "다시 보지 않기", exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "설문 다음에 하기" })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const bounds = await dialog.locator("button, input, select, textarea").evaluateAll((nodes) =>
      nodes.map((node) => ({
        width: node.getBoundingClientRect().width,
        height: node.getBoundingClientRect().height,
      })),
    );
    expect(bounds.every((b) => b.width >= 44 && b.height >= 44)).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.getByRole("radio", { name: "4점" }).check();
    await page.getByLabel("도움이 된 부분 (선택)").selectOption("PRODUCT_RECOMMENDATION");
    await page.getByLabel("한 줄 의견 (선택)").fill("설명이 간단해서 좋아요");
    await page.screenshot({ path: testInfo.outputPath(`csat-${width}.png`), fullPage: true });
    const savedResponse = page.waitForResponse((response) =>
      response.url().endsWith("/api/v1/diagnostics/csat/responses"),
    );
    await page.getByRole("button", { name: "평가 제출하기" }).click();
    const response = await savedResponse;
    expect(await response.json()).toMatchObject({ success: true });
    expect(response.status()).toBe(200);
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("status").filter({ hasText: "소중한 의견 감사합니다!" }),
    ).toBeVisible();
    expect(command("read")).toMatchObject({
      status: "COMPLETED",
      rating: 4,
      feedbackComment: "설명이 간단해서 좋아요",
    });
    await page.reload();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const eligible = await page.request.get("/api/v1/diagnostics/csat/eligibility");
    expect((await eligible.json()).data).toMatchObject({ isEligible: false, reason: "COMPLETED" });
  });
test("permanent dismissal persists across mypage/home and refresh", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "다시 보지 않기", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(command("read")).toMatchObject({ status: "DISMISSED_PERMANENT", rating: null });
  await page.goto("/mypage");
  const result = await page.request.get("/api/v1/diagnostics/csat/eligibility");
  expect((await result.json()).data.reason).toBe("DISMISSED_PERMANENT");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("Escape defers for 24 hours and a failed dismissal can retry the same choice", async ({
  page,
}) => {
  let failed = false;
  await page.route("**/api/v1/diagnostics/csat/responses", async (route) => {
    if (!failed) {
      failed = true;
      await route.abort("failed");
    } else await route.continue();
  });
  await page.goto("/mypage");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("저장하지 못했어요");
  expect(command("read")).toBeNull();
  await page.getByRole("button", { name: "같은 선택 다시 시도" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const row = z
    .object({ status: z.literal("DISMISSED_TEMPORARY"), dismissedUntil: z.string() })
    .parse(command("read"));
  expect(new Date(row.dismissedUntil).getTime() - Date.now()).toBeGreaterThan(23 * 3600000);
  await page.reload();
  const result = await page.request.get("/api/v1/diagnostics/csat/eligibility");
  expect((await result.json()).data.reason).toBe("DEFERRED");
});
