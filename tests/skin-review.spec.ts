import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { z } from "zod";
import { initialReviewRange, reviewDataSchema, shiftReviewDate } from "@/lib/review/types";
import { stateSchema } from "@/lib/consultation/types";

test.use({
  trace: "off",
  baseURL: async ({ baseURL }, provide) => provide(baseURL?.replace("127.0.0.1", "localhost")),
});
const statePath = `/tmp/sikin-dashboard-fixture-${randomUUID()}.json`;
const accountSchema = z.object({ token: z.string(), memberId: z.string(), strangerId: z.string() });
const datesSchema = z.object({
  today: z.iso.date(),
  oldDate: z.iso.date(),
  productId: z.uuid(),
  otherToken: z.string(),
});
let fixture: z.infer<typeof accountSchema> & z.infer<typeof datesSchema>;
function command(action: string): unknown {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "tests/fixtures/dashboard-data.ts",
        action,
        statePath,
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 20000 },
    ),
  ) as unknown;
}
test.beforeEach(() => {
  const account = accountSchema.parse(command("initialize"));
  fixture = { ...account, ...datesSchema.parse(command("review")) };
});
test.afterEach(() => {
  command("cleanup");
});
async function login(context: BrowserContext, baseURL?: string) {
  if (!baseURL) throw Error("Local base URL required");
  await context.addCookies([
    {
      name: "app_session_token",
      value: fixture.token,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}
async function open(page: Page) {
  await page.goto("/snapshot/review");
  const range = initialReviewRange(fixture.today);
  await expect(
    page.getByRole("heading", { name: `${range.from} ~ ${range.to} 기록`, exact: true }),
  ).toBeVisible();
}
async function period(page: Page, from = fixture.oldDate, to = from) {
  await page.getByLabel("시작일", { exact: true }).fill(from);
  await page.getByLabel("종료일", { exact: true }).fill(to);
  await page.getByRole("button", { name: "기간 기록 보기", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: `${from} ~ ${to} 기록`, exact: true }),
  ).toBeVisible();
}
async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page
      .locator("main a,main button,main input,main select,main textarea")
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => n.getClientRects().length)
          .filter((n) => {
            const b = n.getBoundingClientRect();
            return b.width < 44 || b.height < 44;
          })
          .map((n) => n.tagName),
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
const syntheticImage =
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="180"><rect width="200" height="180" fill="#e5e7eb"/><text x="15" y="90" font-size="14">Synthetic test photo</text></svg>';

for (const width of [320, 1280])
  test(`owned history is factual and explicitly added to the existing consultation note at ${width}px`, async ({
    page,
    context,
    baseURL,
  }, info) => {
    await login(context, baseURL);
    await page.setViewportSize({ width, height: 960 });
    await page.route(
      (url) =>
        (url.pathname.startsWith("/api/v1/privacy/photos/") && url.pathname.endsWith("/image")) ||
        url.hostname === "snapshot-vault.invalid",
      (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: syntheticImage }),
    );
    if (!baseURL) throw Error("Local base URL required");
    const initial = await context.request.post("/api/v1/consultation", {
      headers: { origin: new URL(baseURL).origin },
      data: {
        type: "save",
        revision: 0,
        note: {
          fields: { onset: "", circumstances: "", changes: "", questions: "원래 저장한 상담 질문" },
          excerpts: [],
        },
      },
    });
    expect(initial.status()).toBe(200);
    let writes = 0,
      sources = 0;
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/consultation") && r.method() === "POST") writes++;
      if (r.url().endsWith("/api/v1/consultation/sources")) sources++;
    });
    await open(page);
    await page.screenshot({ path: info.outputPath(`review-entry-${width}.png`) });
    await period(page);
    const day = page.getByRole("article", { name: `${fixture.oldDate} 기록`, exact: true });
    await expect(day).toContainText("오래된 느낌 메모: 세안 뒤 당김");
    await expect(day).toContainText("기록을 살펴볼 보습제");
    await expect(day).toContainText("과거 루틴 배치: 기록 없음");
    await expect(day).not.toContainText("현재 배치");
    await expect(page.locator("main")).not.toContainText("AI_SCORE_NEVER_INCLUDED");
    await expect(page.locator("main")).not.toContainText("다른 계정의 비공개 메모");
    await expect(day.getByRole("checkbox")).toHaveCount(3);
    await layout(page);
    await day.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`review-day-${width}.png`) });
    for (const box of await day.getByRole("checkbox").all()) {
      await box.focus();
      await page.keyboard.press("Space");
      await expect(box).toBeChecked();
    }
    await page
      .getByRole("button", { name: "선택한 기록을 상담 노트에서 확인", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "기존 피부 상담 준비 노트", exact: true }),
    ).toBeFocused();
    const add = page.getByRole("button", {
      name: "직접 고른 기록을 노트 초안에 추가",
      exact: true,
    });
    await expect(add).toBeEnabled();
    await expect(page.getByLabel("궁금한 점 · 상담에서 물어볼 질문", { exact: true })).toHaveValue(
      "원래 저장한 상담 질문",
    );
    await expect(page.getByRole("list", { name: "노트에 포함할 기록", exact: true })).toHaveCount(
      0,
    );
    expect(writes).toBe(0);
    expect(sources).toBe(0);
    await add.click();
    await expect(
      page.getByRole("list", { name: "노트에 포함할 기록", exact: true }).getByRole("listitem"),
    ).toHaveCount(3);
    await add.click();
    await expect(
      page.getByRole("list", { name: "노트에 포함할 기록", exact: true }).getByRole("listitem"),
    ).toHaveCount(3);
    await page.screenshot({ path: info.outputPath(`review-note-screen-${width}.png`) });
    await page.getByRole("button", { name: "정리한 내용 확인하기", exact: true }).click();
    const preview = page.getByRole("article", { name: "정리한 상담 노트", exact: true });
    await expect(preview).toContainText("오래된 느낌 메모");
    await expect(preview).toContainText("원래 저장한 상담 질문");
    await expect(preview).not.toContainText("https://");
    await expect(preview).not.toContainText("AI_SCORE");
    await expect(preview).not.toContainText("최근 느낌 메모");
    await page.emulateMedia({ media: "print" });
    await expect(preview).toBeVisible();
    await expect(page.getByRole("form", { name: "돌아보기 기간", exact: true })).not.toBeVisible();
    await expect(day).not.toBeVisible();
    await page.screenshot({ path: info.outputPath(`review-note-print-${width}.png`) });
    await page.emulateMedia({ media: "screen" });
    await page.getByRole("button", { name: "계정에 노트 저장", exact: true }).click();
    await expect(page.getByText("현재 로그인 계정에 저장했어요.", { exact: true })).toBeVisible();
    expect(writes).toBe(1);
    const saved = stateSchema.parse(
      (await (await context.request.get("/api/v1/consultation")).json()).data,
    );
    expect(saved.note?.excerpts).toHaveLength(3);
    expect(saved.note?.fields.questions).toBe("원래 저장한 상담 질문");
    await layout(page);
  });

test("guest entry links do not request private records and account change never reuses another member's view", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  await page.route(
    (url) =>
      (url.pathname.startsWith("/api/v1/privacy/photos/") && url.pathname.endsWith("/image")) ||
      url.hostname === "snapshot-vault.invalid",
    (route) => route.fulfill({ contentType: "image/svg+xml", body: syntheticImage }),
  );
  let loads = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/v1/skin-review")) loads++;
  });
  for (const entry of ["/mypage", "/snapshot"]) {
    await page.goto(entry);
    await page.getByRole("link", { name: "내 피부 기록 돌아보기", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "내 기록은 로그인 후 확인할 수 있어요", exact: true }),
    ).toBeVisible();
  }
  expect(loads).toBe(0);
  await login(context, baseURL);
  await open(page);
  await period(page);
  await expect(page.locator("main")).toContainText("오래된 느낌 메모");
  if (!baseURL) throw Error("Local base URL required");
  const outsider = await browser.newContext({ baseURL });
  await outsider.addCookies([
    {
      name: "app_session_token",
      value: fixture.otherToken,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const otherPage = await outsider.newPage();
  await otherPage.route(
    (url) =>
      (url.pathname.startsWith("/api/v1/privacy/photos/") && url.pathname.endsWith("/image")) ||
      url.hostname === "snapshot-vault.invalid",
    (route) => route.fulfill({ contentType: "image/svg+xml", body: syntheticImage }),
  );
  await open(otherPage);
  await period(otherPage);
  await expect(otherPage.locator("main")).toContainText("다른 계정의 비공개 메모");
  await expect(otherPage.locator("main")).not.toContainText("오래된 느낌 메모");
  await outsider.close();
  await context.addCookies([
    {
      name: "app_session_token",
      value: fixture.otherToken,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.getByRole("button", { name: "기간 기록 보기", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("로그인 상태가 바뀌어");
  await expect(page.locator("main")).not.toContainText("오래된 느낌 메모");
  await expect(page.locator("main")).not.toContainText("다른 계정의 비공개 메모");
  await page.getByRole("button", { name: "페이지 새로고침", exact: true }).click();
  const initial = initialReviewRange(fixture.today);
  await expect(
    page.getByRole("heading", { name: `${initial.from} ~ ${initial.to} 기록`, exact: true }),
  ).toBeVisible();
  await period(page);
  await expect(page.locator("main")).toContainText("다른 계정의 비공개 메모");
  await context.clearCookies();
  await page.getByRole("button", { name: "기간 기록 보기", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("로그인");
  await expect(page.locator("main")).not.toContainText("오래된 느낌 메모");
});

test("empty dates, failed requests, invalid ranges and private photo retries preserve honest states", async ({
  page,
  context,
  baseURL,
}, info) => {
  await login(context, baseURL);
  await page.setViewportSize({ width: 320, height: 960 });
  const actual = reviewDataSchema.parse(
    (
      await (
        await context.request.get(
          `/api/v1/skin-review?from=${fixture.oldDate}&to=${fixture.oldDate}`,
        )
      ).json()
    ).data,
  );
  actual.days[0].photo!.thumbnailUrl = "https://snapshot-vault.invalid/synthetic-retry-photo";
  let failImage = true;
  await page.route(
    (url) =>
      (url.pathname.startsWith("/api/v1/privacy/photos/") && url.pathname.endsWith("/image")) ||
      url.hostname === "snapshot-vault.invalid",
    (r) =>
      failImage
        ? r.fulfill({ status: 403, body: "expired" })
        : r.fulfill({ status: 200, contentType: "image/svg+xml", body: syntheticImage }),
  );
  await open(page);
  await page.route("**/api/v1/skin-review?*", (route) =>
    route.fulfill({ status: 503, json: { success: false, error: { message: "합성 연결 실패" } } }),
  );
  await page.getByRole("button", { name: "기간 기록 보기", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("합성 연결 실패");
  await expect(page.getByLabel("시작일", { exact: true })).toHaveValue(
    initialReviewRange(fixture.today).from,
  );
  await page.unroute("**/api/v1/skin-review?*");
  await period(page);
  await page.route("**/api/v1/skin-review?*", (route) =>
    route.fulfill({ json: { success: true, data: actual } }),
  );
  await page.getByRole("button", { name: "기간 기록 보기", exact: true }).click();
  await expect(
    page.getByText("사진을 불러오지 못했어요. 위의 기간 기록 보기를 다시 눌러 확인해 주세요.", {
      exact: true,
    }),
  ).toBeVisible();
  failImage = false;
  await page.getByRole("button", { name: "기간 기록 보기", exact: true }).click();
  await expect(
    page.getByRole("img", { name: `${fixture.oldDate} 피부 기록 사진`, exact: true }),
  ).toBeVisible();
  await page.unroute("**/api/v1/skin-review?*");
  const absent = "2000-01-01";
  await period(page, absent);
  await expect(
    page.getByRole("status").filter({ hasText: "선택한 기간에는 기록 없음" }),
  ).toBeVisible();
  const empty = page.getByRole("article", { name: `${absent} 기록`, exact: true });
  await expect(empty.getByRole("checkbox")).toHaveCount(0);
  await expect(empty.getByText("기록 없음", { exact: true })).toHaveCount(3);
  await layout(page);
  await empty.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("review-empty-320.png") });
  await page.getByLabel("시작일", { exact: true }).fill(shiftReviewDate(fixture.today, -90));
  await page.getByLabel("종료일", { exact: true }).fill(fixture.today);
  await page.getByRole("button", { name: "기간 기록 보기", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("최대 90일");
});
