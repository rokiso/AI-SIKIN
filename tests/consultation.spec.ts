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
let fixture: z.infer<typeof fixtureSchema> | undefined;
const fixtureSchema = z.object({ token: z.string() });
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
  if (!baseURL || !fixture) throw Error("Missing local fixture");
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
async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const small = await page
    .locator(
      'main button, main a, main summary, main textarea, main label:has(input[type="checkbox"])',
    )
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
  test(`guest writes only in memory, copies and prints a scoped note at ${width}px`, async ({
    page,
    context,
  }, info) => {
    await page.setViewportSize({ width, height: 960 });
    const calls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/consultation")) calls.push(r.url());
    });
    await page.goto("/consultation");
    await expect(page.getByText("로그인 전 · 이 화면에서만 작성")).toBeVisible();
    await expect(page.getByRole("button", { name: "기록에서 선택하기", exact: true })).toHaveCount(
      0,
    );
    await expect(page.getByRole("button", { name: "정리한 내용 확인하기" })).toBeDisabled();
    await layout(page);
    await page.screenshot({ path: info.outputPath(`consultation-empty-${width}.png`) });
    await page
      .getByLabel("관찰·기억 · 고민을 느끼기 시작한 시점", { exact: true })
      .fill("지난주쯤");
    await page
      .getByLabel("관찰·기억 · 불편했던 상황과 관찰한 사실", { exact: true })
      .fill("세안 직후 볼이 당겼음");
    await page
      .getByLabel("관찰·기억 · 최근 바꾼 제품이나 생활 습관", { exact: true })
      .fill("잠자는 시간이 달라짐");
    await page
      .getByLabel("궁금한 점 · 상담에서 물어볼 질문", { exact: true })
      .fill("세안 횟수를 어떻게 조절할까요?");
    await page.getByRole("button", { name: "정리한 내용 확인하기" }).focus();
    await page.keyboard.press("Enter");
    const article = page.getByRole("article", { name: "정리한 상담 노트" });
    await expect(article).toBeFocused();
    await expect(article).toContainText("[관찰·기억]");
    await expect(article).toContainText("[궁금한 점]");
    await expect(article).toContainText("포함한 기록 없음");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "내용 복사", exact: true }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "현재 정리한 내용을 복사했어요" }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      "세안 직후 볼이 당겼음",
    );
    await page.evaluate(() =>
      Object.defineProperty(window, "print", {
        value: () => document.documentElement.setAttribute("data-note-print", "requested"),
      }),
    );
    await page.getByRole("button", { name: "노트 인쇄" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-note-print", "requested");
    await layout(page);
    await page.screenshot({ path: info.outputPath(`consultation-review-${width}.png`) });
    await page.emulateMedia({ media: "print" });
    await expect(article).toBeVisible();
    await expect(page.getByRole("form", { name: "상담 준비 노트 작성" })).not.toBeVisible();
    await expect(page.getByRole("button", { name: "내용 복사", exact: true })).not.toBeVisible();
    await expect(page.getByRole("navigation", { name: "주요 메뉴" })).toHaveCount(0);
    await page.pdf({ path: info.outputPath(`consultation-print-${width}.pdf`), format: "A4" });
    await page.screenshot({ path: info.outputPath(`consultation-print-${width}.png`) });
    await page.emulateMedia({ media: "screen" });
    const stored = await page.evaluate(() =>
      [...Object.values(localStorage), ...Object.values(sessionStorage)].join("\n"),
    );
    expect(stored).not.toContain("세안 직후 볼이 당겼음");
    expect(calls).toEqual([]);
    page.once("dialog", (dialog) => dialog.accept());
    await page.reload();
    await expect(
      page.getByLabel("관찰·기억 · 불편했던 상황과 관찰한 사실", { exact: true }),
    ).toHaveValue("");
  });
test("member chooses sources explicitly, saves privately and clears only the note", async ({
  page,
  context,
  browser,
  baseURL,
}, info) => {
  await login(context, baseURL);
  command("record");
  const product = {
    name: "선택하지 않은 크림",
    kind: "MOISTURIZER",
    startedOn: null,
    note: "노트에 넣지 않을 제품 메모",
  };
  let response = await page.request.post("/api/v1/routine", {
    headers: { origin: baseURL! },
    data: { revision: 0, command: { type: "add", product } },
  });
  expect(response.ok()).toBe(true);
  const routine = await response.json();
  response = await page.request.post("/api/v1/routine", {
    headers: { origin: baseURL! },
    data: {
      revision: routine.data.revision,
      command: { type: "note", date: routine.data.today, text: "선택한 느낌: 세안 뒤 따가웠음" },
    },
  });
  expect(response.ok()).toBe(true);
  let sourceLoads = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/v1/consultation/sources")) sourceLoads++;
  });
  await page.setViewportSize({ width: 320, height: 960 });
  await page.goto("/consultation");
  await expect(page.getByText("아직 저장한 상담 노트가 없어요.", { exact: false })).toBeVisible();
  expect(sourceLoads).toBe(0);
  await page.route("**/api/v1/consultation/sources", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        error: { code: "NOTE_UNAVAILABLE", message: "기록 조회 재시도 검증" },
      }),
    }),
  );
  await page.getByRole("button", { name: "기록에서 선택하기", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("기록 조회 재시도 검증");
  await expect(page.getByText("포함한 기록 0/20개", { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("consultation-source-error-320.png") });
  await page.unroute("**/api/v1/consultation/sources");
  await page.getByRole("button", { name: "기록에서 선택하기", exact: true }).click();
  await page.locator("summary").filter({ hasText: "기존 느낌 메모" }).click();
  await page.getByRole("checkbox", { name: /느낌 메모/ }).focus();
  await page.keyboard.press("Space");
  await page.locator("summary").filter({ hasText: "피부 사진 기록 날짜" }).click();
  await page.getByRole("checkbox", { name: /피부 기록/ }).check();
  await expect(
    page.getByRole("list", { name: "노트에 포함할 기록" }).getByRole("listitem"),
  ).toHaveCount(2);
  await page
    .getByLabel("궁금한 점 · 상담에서 물어볼 질문", { exact: true })
    .fill("<script>관찰 기록은 그대로 적어요</script>");
  await page.getByRole("button", { name: "계정에 노트 저장", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "현재 로그인 계정에 저장했어요." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "정리한 내용 확인하기" }).click();
  const article = page.getByRole("article", { name: "정리한 상담 노트" });
  await expect(article).toContainText("선택한 느낌");
  await expect(article).not.toContainText("선택하지 않은 크림");
  await expect(article).not.toContainText("오늘의 검증용 피부 피드백");
  await expect(article.locator("script")).toHaveCount(0);
  await layout(page);
  await page.screenshot({ path: info.outputPath("consultation-member-320.png") });
  await page.reload();
  await expect(
    page.getByRole("list", { name: "노트에 포함할 기록" }).getByRole("listitem"),
  ).toHaveCount(2);
  expect(sourceLoads).toBe(2);
  const other = await browser.newContext({ baseURL, viewport: { width: 320, height: 960 } });
  await login(other, baseURL);
  const tab = await other.newPage();
  await tab.goto("/consultation");
  await expect(tab.getByLabel("궁금한 점 · 상담에서 물어볼 질문", { exact: true })).toHaveValue(
    "<script>관찰 기록은 그대로 적어요</script>",
  );
  await other.close();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "계정 노트 비우기", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "계정 노트를 비웠어요" })).toBeVisible();
  await expect(page.getByRole("list", { name: "노트에 포함할 기록" })).toHaveCount(0);
  await page.getByRole("button", { name: /기록.*불러오기|기록에서 선택하기/ }).click();
  await expect(page.locator("summary").filter({ hasText: "기존 느낌 메모 · 1개" })).toBeVisible();
});
test("failed reads and saves preserve drafts; expired account never saves a guest copy", async ({
  page,
  context,
  baseURL,
}, info) => {
  await login(context, baseURL);
  await page.route("**/api/v1/consultation", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        error: { code: "NOTE_UNAVAILABLE", message: "검증용 일시 오류" },
      }),
    }),
  );
  await page.setViewportSize({ width: 320, height: 960 });
  await page.goto("/consultation");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("검증용 일시 오류");
  await page.screenshot({ path: info.outputPath("consultation-read-error-320.png") });
  await page.unroute("**/api/v1/consultation");
  await page.getByRole("button", { name: "저장된 노트 다시 불러오기" }).click();
  await page
    .getByLabel("관찰·기억 · 불편했던 상황과 관찰한 사실", { exact: true })
    .fill("실패해도 남길 초안");
  await page.route("**/api/v1/consultation", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await page.getByRole("button", { name: "계정에 노트 저장", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "저장 결과를 확인하지 못했어요",
  );
  await expect(
    page.getByLabel("관찰·기억 · 불편했던 상황과 관찰한 사실", { exact: true }),
  ).toHaveValue("실패해도 남길 초안");
  await expect(page.getByRole("button", { name: "계정에 노트 저장", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "정리한 내용 확인하기" }).click();
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(Error("clipboard denied")) },
      configurable: true,
    }),
  );
  await page.getByRole("button", { name: "내용 복사", exact: true }).click();
  await expect(page.getByLabel("직접 복사할 내용")).toBeFocused();
  await expect(page.getByLabel("직접 복사할 내용")).toContainText("실패해도 남길 초안");
  await layout(page);
  await page.screenshot({ path: info.outputPath("consultation-draft-error-320.png") });
  await page.unroute("**/api/v1/consultation");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "저장된 노트 다시 불러오기" }).click();
  await expect(
    page.getByLabel("관찰·기억 · 불편했던 상황과 관찰한 사실", { exact: true }),
  ).toHaveValue("");
  await page
    .getByLabel("관찰·기억 · 불편했던 상황과 관찰한 사실", { exact: true })
    .fill("만료 뒤에도 남길 초안");
  await context.clearCookies();
  await page.getByRole("button", { name: "계정에 노트 저장", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("로그인");
  await expect(page.getByText("로그인 계정에 직접 저장하는 노트")).toBeVisible();
  expect(
    await page.evaluate(() =>
      [...Object.values(sessionStorage), ...Object.values(localStorage)].join("\n"),
    ),
  ).not.toContain("만료 뒤에도 남길 초안");
});
test("guide and mypage link to the note and empty source selection is usable", async ({
  page,
  context,
  baseURL,
}, info) => {
  await page.goto("/catalog/products/concerns");
  await page.getByRole("link", { name: "피부 상담 준비 노트 작성하기" }).click();
  await expect(page).toHaveURL(/\/consultation$/);
  await page.goto("/mypage");
  await page.getByRole("link", { name: "피부 상담 준비 노트", exact: true }).click();
  await expect(page).toHaveURL(/\/consultation$/);
  await login(context, baseURL);
  await page.reload();
  await page.getByRole("button", { name: "기록에서 선택하기", exact: true }).click();
  await expect(page.getByText("선택할 기존 기록이 없어요.", { exact: false })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 960 });
  await layout(page);
  await page.screenshot({ path: info.outputPath("consultation-sources-empty-320.png") });
});
