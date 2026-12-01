import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test, type Page, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { z } from "zod";
test.use({
  trace: "off",
  baseURL: async ({ baseURL }, provide) => {
    await provide(baseURL?.replace("127.0.0.1", "localhost"));
  },
});
const fixturePath = `/tmp/sikin-dashboard-fixture-${randomUUID()}.json`;
const fixtureSchema = z.object({ token: z.string() });
let fixture: z.infer<typeof fixtureSchema> | undefined;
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
        fixturePath,
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15000 },
    ),
  ) as unknown;
}
test.beforeEach(() => {
  fixture = fixtureSchema.parse(command("initialize"));
});
test.afterEach(() => {
  if (fixture) {
    command("cleanup");
    fixture = undefined;
  }
});
async function login(context: BrowserContext, baseURL: string | undefined) {
  if (!fixture || !baseURL) throw new Error("Local fixture missing");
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
async function addProduct(page: Page) {
  await page.getByRole("button", { name: "제품 등록하기", exact: true }).click();
  await page.getByLabel("제품명 (필수)").fill("이미 가진 크림");
  await page.getByLabel("사용 시작일 (선택)").fill("2026-01-01");
  await page.getByRole("button", { name: "제품 등록 완료", exact: true }).click();
  await expect(page.getByRole("form", { name: "제품 등록", exact: true })).toHaveCount(0);
}
async function cabinetCard(page: Page) {
  const card = page
    .getByRole("list", { name: "내 보관함 제품" })
    .getByRole("listitem")
    .filter({ hasText: "이미 가진 크림" });
  if ((await card.locator("details").getAttribute("open")) === null)
    await card.locator("summary").click();
  return card;
}
async function edit(page: Page) {
  const card = await cabinetCard(page);
  await card.getByRole("button", { name: "보관 정보 기록·수정" }).click();
  await expect(page.getByLabel("개봉일 (선택)")).toBeFocused();
  return card;
}
async function save(page: Page) {
  await page.getByRole("button", { name: "보관 정보 저장", exact: true }).click();
  await expect(page.getByRole("form", { name: "이미 가진 크림 보관 정보 편집" })).toHaveCount(0);
}
async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const small = await page
    .locator(
      'main a, main button, main summary, main input:not([type="radio"]):not([type="checkbox"]), main select, main textarea, main label:has(input[type="radio"])',
    )
    .evaluateAll((nodes) =>
      nodes.flatMap((node) => {
        if (!node.getClientRects().length) return [];
        const box = node.getBoundingClientRect();
        return box.width < 44 || box.height < 44 ? [node.textContent] : [];
      }),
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
  test(`cabinet shares products, preserves unknown dates and tidies routines at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 960 });
    const serverRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/v1/routine")) serverRequests.push(request.method());
    });
    await page.goto("/routine/cabinet");
    await expect(page).toHaveTitle("내 화장품 보관함 | MIRUVIA");
    await expect(page.getByRole("heading", { name: "아직 보관할 제품이 없어요" })).toBeVisible();
    await layout(page);
    await page.screenshot({ path: info.outputPath(`cabinet-empty-${width}.png`) });
    await page.getByRole("link", { name: "루틴에서 제품 등록·수정하기" }).click();
    await expect(page.getByRole("heading", { name: /가지고 있는 제품/ })).toBeFocused();
    await addProduct(page);
    const library = page.getByRole("list", { name: "내 제품 목록" }).getByRole("listitem");
    await library.locator("summary").click();
    await library.getByRole("button", { name: "아침에 배치" }).click();
    await library.getByRole("button", { name: "저녁에 배치" }).click();
    for (const period of ["아침", "저녁"])
      await page
        .getByRole("list", { name: `${period} 제품 사용 순서` })
        .getByRole("checkbox")
        .check();
    await page.getByLabel("느낌 메모 (선택 · 500자)").fill("기존 피부 느낌 메모는 남겨두기");
    await page.getByRole("button", { name: "느낌 메모 체험에 반영" }).click();
    await page.getByRole("link", { name: /내 화장품 보관함/ }).click();
    let card = await cabinetCard(page);
    await expect(card.getByText("확인 필요", { exact: true })).toHaveCount(3);
    await expect(page.getByRole("button", { name: "제품 등록하기", exact: true })).toHaveCount(0);
    await edit(page);
    await expect(page.getByLabel("개봉일 (선택)")).toHaveValue("");
    await expect(page.getByLabel("제품에 표시된 사용기한 (선택)")).toHaveValue("");
    await expect(page.getByRole("spinbutton", { name: "기간 숫자" })).toHaveValue("");
    await page.getByLabel("개봉일 (선택)").fill("2026-02-01");
    await page.getByLabel("제품에 표시된 사용기한 (선택)").fill("2027-12-01");
    await page.getByRole("spinbutton", { name: "기간 숫자" }).fill("12");
    await page.getByLabel("보관 메모 (선택 · 300자)").fill("제조사 표시 확인 · 실내 보관");
    await layout(page);
    await page
      .getByRole("form", { name: "이미 가진 크림 보관 정보 편집" })
      .evaluate((node) => node.scrollIntoView({ block: "start" }));
    await page.screenshot({ path: info.outputPath(`cabinet-form-${width}.png`) });
    await save(page);
    await page.reload();
    card = await cabinetCard(page);
    await expect(card).toContainText("12개월 · 제품 표시 기준");
    await expect(card).toContainText("2027-12-01");
    await expect(card).not.toContainText("2027-02-01");
    const safety = page
      .locator("summary")
      .filter({ hasText: "날짜가 남아도 안전을 보장하지 않아요" });
    await safety.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/제품에 적힌 사용·보관 방법과 변색/)).toBeVisible();
    await page.getByRole("radio", { name: "사용 중", exact: true }).check();
    await edit(page);
    const finished = width === 320 ? "FINISHED" : "STOPPED";
    await page.getByRole("combobox", { name: "사용 상태", exact: true }).selectOption(finished);
    await save(page);
    await expect(page.getByRole("heading", { name: "이 상태의 제품은 없어요" })).toBeVisible();
    await page.getByRole("button", { name: "전체 제품 보기" }).click();
    await expect(page.getByRole("radio", { name: "전체", exact: true })).toBeFocused();
    card = await cabinetCard(page);
    await expect(card).toContainText(width === 320 ? "사용 완료" : "사용 중단");
    await layout(page);
    await card.evaluate((node) => node.scrollIntoView({ block: "start" }));
    await page.screenshot({ path: info.outputPath(`cabinet-status-${width}.png`) });
    await card.getByRole("link", { name: "아침 루틴 보기" }).click();
    await expect(page.getByRole("heading", { name: "아침 루틴", exact: true })).toBeFocused();
    for (const period of ["아침", "저녁"])
      await expect(
        page.getByRole("list", { name: `${period} 제품 사용 순서` }).getByRole("listitem"),
      ).toHaveCount(0);
    await expect(page.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue(
      "기존 피부 느낌 메모는 남겨두기",
    );
    const inactive = page.getByRole("list", { name: "내 제품 목록" }).getByRole("listitem");
    await inactive.locator("summary").click();
    await expect(inactive.getByRole("button", { name: "아침에 배치" })).toBeDisabled();
    await page.getByRole("link", { name: /내 화장품 보관함/ }).click();
    await edit(page);
    await page.getByRole("combobox", { name: "사용 상태", exact: true }).selectOption("IN_USE");
    await save(page);
    card = await cabinetCard(page);
    await card.getByRole("button", { name: "아침에 배치" }).click();
    await card.getByRole("link", { name: "아침 루틴 보기" }).click();
    await expect(
      page.getByRole("list", { name: "아침 제품 사용 순서" }).getByRole("listitem"),
    ).toHaveCount(1);
    await expect(
      page.getByRole("list", { name: "저녁 제품 사용 순서" }).getByRole("listitem"),
    ).toHaveCount(0);
    expect(serverRequests).toEqual([]);
  });

test("cabinet metadata copies only by choice and persists privately across browsers", async ({
  page,
  context,
  browser,
  baseURL,
}, info) => {
  await page.goto("/routine");
  await addProduct(page);
  await page.getByRole("link", { name: /내 화장품 보관함/ }).click();
  await edit(page);
  await page.getByLabel("보관 메모 (선택 · 300자)").fill("계정 이전을 선택할 보관 메모");
  await save(page);
  await login(context, baseURL);
  await page.reload();
  await expect(page.getByRole("heading", { name: "로그인 계정에 저장하는 보관함" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "아직 보관할 제품이 없어요" })).toBeVisible();
  await page.getByRole("button", { name: "체험 제품·배치를 계정에 저장" }).click();
  let card = await cabinetCard(page);
  await expect(card).toContainText("계정 이전을 선택할 보관 메모");
  const other = await browser.newContext({ baseURL, viewport: { width: 320, height: 960 } });
  try {
    await login(other, baseURL);
    const next = await other.newPage();
    await next.goto("/routine/cabinet");
    card = await cabinetCard(next);
    await expect(card).toContainText("계정 이전을 선택할 보관 메모");
    await expect(card.getByText("확인 필요", { exact: true })).toHaveCount(3);
    await layout(next);
    await card.evaluate((node) => node.scrollIntoView({ block: "start" }));
    await next.screenshot({ path: info.outputPath("cabinet-account-320.png") });
  } finally {
    await other.close();
  }
});

test("cabinet retry preserves metadata drafts and an expired account never falls back to trial saving", async ({
  page,
  context,
  baseURL,
}, info) => {
  await page.setViewportSize({ width: 320, height: 960 });
  await login(context, baseURL);
  await page.goto("/routine");
  await addProduct(page);
  await page.route("**/api/v1/routine", (route) =>
    route.fulfill({
      status: 503,
      json: {
        success: false,
        error: { code: "ROUTINE_UNAVAILABLE", message: "보관 정보를 불러오지 못했어요." },
      },
    }),
  );
  await page.goto("/routine/cabinet");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "보관 정보를 불러오지 못했어요",
  );
  await page.unroute("**/api/v1/routine");
  await page.getByRole("button", { name: "보관함 다시 불러오기" }).click();
  await edit(page);
  await page.getByLabel("보관 메모 (선택 · 300자)").fill("작성 중인 보관 메모");
  await page.route("**/api/v1/routine", (route) =>
    route.request().method() === "POST" ? route.abort("failed") : route.continue(),
  );
  await page.getByRole("button", { name: "보관 정보 저장", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "저장 결과를 확인하지 못했어요",
  );
  await expect(page.getByLabel("보관 메모 (선택 · 300자)")).toHaveValue("작성 중인 보관 메모");
  await page.getByRole("main").getByRole("alert").scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("cabinet-error-320.png") });
  await page.unroute("**/api/v1/routine");
  await page.getByRole("button", { name: "보관함 다시 불러오기" }).click();
  await expect(page.getByRole("button", { name: "보관 정보 저장", exact: true })).toBeEnabled();
  await context.clearCookies();
  await page.getByRole("button", { name: "보관 정보 저장", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("다시 로그인해 주세요");
  await expect(page.getByRole("heading", { name: "로그인 계정에 저장하는 보관함" })).toBeVisible();
});

test("cabinet is linked from mypage", async ({ page }) => {
  await page.goto("/mypage");
  await page.getByRole("link", { name: "내 화장품 보관함", exact: true }).click();
  await expect(page).toHaveURL(/\/routine\/cabinet$/);
  await expect(page.getByRole("heading", { name: "가진 제품, 표시부터 살펴봐요" })).toBeVisible();
});
