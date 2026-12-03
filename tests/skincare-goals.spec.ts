import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { z } from "zod";

test.use({
  trace: "off",
  baseURL: async ({ baseURL }, provide) => provide(baseURL?.replace("127.0.0.1", "localhost")),
});
const statePath = `/tmp/sikin-dashboard-fixture-${randomUUID()}.json`;
const fixtureSchema = z.object({
  token: z.string(),
  expiredToken: z.string(),
  memberId: z.string(),
  recordDate: z.string(),
});
let fixture: z.infer<typeof fixtureSchema>;
function command(action: string) {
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
  fixture = fixtureSchema.parse(command("initialize"));
});
test.afterEach(() => {
  command("cleanup");
});
async function login(context: BrowserContext, baseURL: string | undefined, token = fixture.token) {
  if (!baseURL) throw Error("Local URL required");
  await context.addCookies([
    { name: "app_session_token", value: token, url: baseURL, httpOnly: true, sameSite: "Lax" },
  ]);
}
async function open(page: Page) {
  await page.goto("/goals");
  await expect(page.getByRole("heading", { name: "작은 관리 습관, 내 속도로" })).toBeVisible();
  await expect(page.getByRole("button", { name: "목표 저장", exact: true })).toBeEnabled();
}
async function add(page: Page, title = "세안 후 당김 살펴보기") {
  await page.getByLabel("목표 이름 (필수)").fill(title);
  await page.getByRole("button", { name: "목표 저장", exact: true }).click();
  await expect(page.getByRole("article", { name: title, exact: true })).toBeVisible();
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
for (const width of [320, 1280])
  test(`trial goals are voluntary, editable, bounded and accessible at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const requests: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/v1/goals")) requests.push(r.method());
    });
    await open(page);
    await expect(page.getByText("아직 정한 목표가 없어요.", { exact: false })).toBeVisible();
    await layout(page);
    await page.getByRole("button", { name: "세안 후 당김 살펴보기", exact: true }).click();
    await expect(page.getByLabel("목표 이름 (필수)")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("돌아볼 날짜 (선택)")).toBeFocused();
    await page.getByLabel("돌아볼 날짜 (선택)").fill("2020-01-01");
    await page.getByLabel("간단한 메모 (선택)").fill("제품을 더 사기 전에 습관부터");
    await page.getByRole("button", { name: "목표 저장", exact: true }).click();
    const first = page.getByRole("article", { name: "세안 후 당김 살펴보기", exact: true });
    await expect(first).toContainText("진행 중");
    await expect(first).toContainText("2020-01-01");
    await expect(page.getByRole("heading", { name: "내가 정한 관리 습관" })).toBeFocused();
    await first.getByRole("button", { name: "이 목표 수정" }).click();
    await page.getByRole("combobox", { name: "목표 상태", exact: true }).selectOption("PAUSED");
    await page.getByRole("button", { name: "목표 수정 저장" }).click();
    await expect(first).toContainText("잠시 쉬기");
    await first.getByRole("button", { name: "이 목표 수정" }).click();
    await page.getByRole("combobox", { name: "목표 상태", exact: true }).selectOption("FINISHED");
    await page.getByRole("button", { name: "목표 수정 저장" }).click();
    await expect(first).toContainText("마무리");
    await add(page, "외출 전 제품 사용법 확인");
    await add(page, "새 제품은 하나씩 살펴보기");
    await expect(page.getByRole("button", { name: "목표 저장", exact: true })).toBeDisabled();
    await layout(page);
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: `/tmp/goals-trial-${width}.png`, fullPage: true });
    await page.reload();
    await expect(page.getByRole("list", { name: "내 관리 목표" }).getByRole("article")).toHaveCount(
      3,
    );
    page.once("dialog", (d) => d.accept());
    await first.getByRole("button", { name: "이 목표 삭제" }).click();
    await expect(page.getByRole("list", { name: "내 관리 목표" }).getByRole("article")).toHaveCount(
      2,
    );
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("miruvia-goals-trial-v1"))).toBeNull();
  });
test("account saves stay private and trial import requires an explicit action", async ({
  page,
  context,
  baseURL,
  browser,
}) => {
  await open(page);
  await add(page, "체험 목표 직접 가져오기");
  await login(context, baseURL);
  await page.reload();
  await expect(page.getByRole("list", { name: "내 관리 목표" }).getByRole("article")).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "체험 목표를 계정으로 직접 가져오기" }).click();
  await expect(
    page.getByRole("article", { name: "체험 목표 직접 가져오기", exact: true }),
  ).toBeVisible();
  await page.getByRole("article").getByRole("button", { name: "이 목표 수정" }).click();
  await page.getByLabel("간단한 메모 (선택)").fill("계정 전용 비공개 메모");
  await page.getByRole("button", { name: "목표 수정 저장" }).click();
  expect(
    await page.evaluate(() =>
      JSON.stringify({ session: { ...sessionStorage }, local: { ...localStorage } }),
    ),
  ).not.toContain("계정 전용 비공개 메모");
  const second = await browser.newContext({ baseURL });
  await login(second, baseURL);
  const ownPage = await second.newPage();
  await ownPage.goto("/goals");
  await expect(ownPage.getByRole("article")).toContainText("계정 전용 비공개 메모");
  await second.close();
  await context.clearCookies();
  await page.reload();
  await expect(page.getByRole("article")).not.toContainText("계정 전용 비공개 메모");
});
test("save uncertainty preserves drafts and blocks repeat writes until a safe reload", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  await open(page);
  await page.route("**/api/v1/goals", async (route) => {
    if (route.request().method() === "POST") await route.abort();
    else await route.continue();
  });
  await page.getByLabel("목표 이름 (필수)").fill("저장 확인이 필요한 초안");
  await page.getByRole("button", { name: "목표 저장", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "저장 결과를 확인하지 못했어요",
  );
  await expect(page.getByLabel("목표 이름 (필수)")).toHaveValue("저장 확인이 필요한 초안");
  await expect(page.getByRole("button", { name: "목표 저장", exact: true })).toBeDisabled();
  await page.unroute("**/api/v1/goals");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "계정 목표 다시 불러오기" }).click();
  await expect(page.getByRole("button", { name: "목표 저장", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "목표 저장", exact: true }).click();
  await expect(page.getByRole("article")).toContainText("저장 확인이 필요한 초안");
});
test("concurrent revision conflict preserves unsaved input and existing source records do not change goal state", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  await open(page);
  await add(page);
  const result = await context.request.get(`${baseURL}/api/v1/goals`);
  const current = await result.json();
  const update = await context.request.post(`${baseURL}/api/v1/goals`, {
    headers: { origin: new URL(baseURL!).origin },
    data: {
      type: "save",
      expectedAccountId: fixture.memberId,
      revision: current.data.revision,
      goals: current.data.goals.map((g: object) => ({ ...g, note: "다른 화면의 메모" })),
    },
  });
  expect(update.status()).toBe(200);
  await page.getByLabel("목표 이름 (필수)").fill("겹친 화면의 초안");
  await page.getByRole("button", { name: "목표 저장", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "다른 화면에서 목표가 바뀌었거나",
  );
  await expect(page.getByLabel("목표 이름 (필수)")).toHaveValue("겹친 화면의 초안");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "계정 목표 다시 불러오기" }).click();
  await expect(page.getByRole("article")).toContainText("다른 화면의 메모");
  command("record");
  await page.getByRole("button", { name: "기존 기록 다시 확인" }).click();
  const activity = page.getByRole("region", { name: "기존 기록을 참고하고 싶다면" });
  await expect(activity.locator("dl")).toContainText("기록 있음");
  await expect(page.getByRole("article")).toContainText("진행 중");
  expect(await (await context.request.get(`${baseURL}/api/v1/goals/activity`)).text()).not.toMatch(
    /s3Key|feedback|test-only/,
  );
});
test("session changes cannot save another account and errors never turn into an empty trial", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  await open(page);
  await page.getByLabel("목표 이름 (필수)").fill("유효한 로그인에서 작성한 초안");
  await login(context, baseURL, fixture.expiredToken);
  await page.getByRole("button", { name: "목표 저장", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("로그인 상태가 바뀌어");
  await expect(page.getByLabel("목표 이름 (필수)")).toHaveValue("");
  await expect(page.getByRole("button", { name: "목표 저장", exact: true })).toBeDisabled();
  expect(await page.evaluate(() => sessionStorage.getItem("miruvia-goals-trial-v1"))).toBeNull();
  await login(context, baseURL);
  await page.route("**/api/v1/goals", (r) =>
    r.fulfill({
      status: 503,
      json: {
        success: false,
        error: { code: "GOALS_UNAVAILABLE", message: "계정 연결 확인 필요" },
      },
    }),
  );
  await page.reload();
  await expect(page.locator("main").getByRole("alert")).toContainText("계정 연결 확인 필요");
  await expect(page.getByText("아직 정한 목표가 없어요.", { exact: false })).toHaveCount(0);
});
test("home, mypage and record review link to the goal page", async ({ page }) => {
  for (const path of ["/", "/mypage", "/snapshot/review"]) {
    await page.goto(path);
    const link = page.locator('main a[href="/goals"]').first();
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/goals$/);
  }
});
