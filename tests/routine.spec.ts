import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type BrowserContext } from "@playwright/test";
import { z } from "zod";
import { routineResponseSchema } from "@/lib/routine/types";

// Auth fixtures are private and must not be captured in HTTP traces.
test.use({
  trace: "off",
  // Match Next.js's canonical local request origin, as the real account-deletion tests do.
  baseURL: async ({ baseURL }, provide) => {
    await provide(baseURL?.replace("127.0.0.1", "localhost"));
  },
});
const fixtureSchema = z.object({ token: z.string(), memberId: z.string() });
let fixture: z.infer<typeof fixtureSchema> | undefined;
const fixturePath = `/tmp/sikin-dashboard-fixture-${randomUUID()}.json`;
function fixtureCommand(action: string): unknown {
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
  fixture = fixtureSchema.parse(fixtureCommand("initialize"));
});
test.afterEach(() => {
  if (fixture) {
    fixtureCommand("cleanup");
    fixture = undefined;
  }
});
async function login(context: BrowserContext, baseURL: string | undefined) {
  if (!fixture || !baseURL) throw new Error("Local member fixture missing");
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
async function addProduct(page: Page, name: string, kind = "MOISTURIZER") {
  await page.getByRole("button", { name: "제품 등록하기", exact: true }).click();
  await expect(page.getByLabel("제품명 (필수)")).toBeFocused();
  await page.getByLabel("제품명 (필수)").fill(name);
  await page.getByRole("combobox", { name: "제품 종류", exact: true }).selectOption(kind);
  await page.getByLabel("사용 시작일 (선택)").fill("2026-01-01");
  await page.getByLabel("제품 메모 (선택 · 200자)").fill("집에 있는 제품. 사용량 확인 중");
  await page.getByRole("button", { name: "제품 등록 완료", exact: true }).click();
  await expect(page.getByRole("form", { name: "제품 등록", exact: true })).toHaveCount(0);
}
async function productCard(page: Page, name: string) {
  const card = page
    .getByRole("list", { name: "내 제품 목록" })
    .getByRole("listitem")
    .filter({ hasText: name });
  if ((await card.locator("details").getAttribute("open")) === null)
    await card.locator("summary").click();
  return card;
}
async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const small = await page
    .locator(
      'main a, main button, main summary, main input:not([type="checkbox"]), main select, main textarea, main label:has(input[type="checkbox"])',
    )
    .evaluateAll((nodes) =>
      nodes.flatMap((node) => {
        if (!node.getClientRects().length) return [];
        const box = node.getBoundingClientRect();
        return box.width < 44 || box.height < 44
          ? [{ text: node.textContent, width: box.width, height: box.height }]
          : [];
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

for (const width of [320, 1280]) {
  test(`guest arranges owned products, reorders by keyboard and records feelings at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const saves: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/v1/routine")) saves.push(request.method());
    });
    await page.goto("/routine");
    await expect(
      page.getByRole("heading", { name: "로그인 전 · 현재 탭에서 체험", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("아직 등록한 제품이 없어요.", { exact: false })).toBeVisible();
    await layout(page);
    await page.screenshot({ path: info.outputPath(`routine-empty-${width}.png`) });
    await addProduct(page, "집에 있던 크림");
    await addProduct(page, "가벼운 로션");
    let cream = await productCard(page, "집에 있던 크림");
    await cream.getByRole("button", { name: "아침에 배치", exact: true }).click();
    await cream.getByRole("button", { name: "저녁에 배치", exact: true }).click();
    const lotion = await productCard(page, "가벼운 로션");
    await lotion.getByRole("button", { name: "아침에 배치", exact: true }).click();
    await expect(page.getByText(/비슷한 역할이 여러 개예요/)).toBeVisible();
    await expect(page.getByText(/토너는 생략해도 괜찮아요/)).toBeVisible();
    const morning = page.getByRole("list", { name: "아침 제품 사용 순서" });
    const move = page.getByRole("button", { name: "집에 있던 크림 아침 순서 아래로", exact: true });
    await move.focus();
    await page.keyboard.press("Enter");
    await expect(morning.getByRole("listitem").first()).toContainText("가벼운 로션");
    const morningCream = morning.getByRole("listitem").filter({ hasText: "집에 있던 크림" });
    await expect(morningCream).toBeFocused();
    await morningCream.getByRole("checkbox").check();
    await expect(
      page.getByRole("list", { name: "저녁 제품 사용 순서" }).getByRole("checkbox"),
    ).not.toBeChecked();
    await page
      .getByLabel("느낌 메모 (선택 · 500자)")
      .fill("오늘은 세안 후 당김. 난방도 켜서 제품 때문인지는 모름.");
    await page.getByRole("button", { name: "느낌 메모 체험에 반영", exact: true }).click();
    await expect(page.getByText(/특정 제품이 원인이라고 자동 판단하지 않아요/)).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("list", { name: "아침 제품 사용 순서" }).getByRole("listitem").first(),
    ).toContainText("가벼운 로션");
    await expect(
      page
        .getByRole("list", { name: "아침 제품 사용 순서" })
        .getByRole("listitem")
        .filter({ hasText: "집에 있던 크림" })
        .getByRole("checkbox"),
    ).toBeChecked();
    await expect(page.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue(/난방/);
    cream = await productCard(page, "집에 있던 크림");
    await cream.getByRole("button", { name: "제품 정보 수정", exact: true }).click();
    await page.getByLabel("제품명 (필수)").fill("수정한 크림");
    await layout(page);
    await page.screenshot({ path: info.outputPath(`routine-editor-${width}.png`) });
    await page.getByRole("button", { name: "제품 수정 완료", exact: true }).click();
    await page
      .getByRole("list", { name: "아침 제품 사용 순서" })
      .getByRole("listitem")
      .filter({ hasText: "가벼운 로션" })
      .getByRole("button", { name: "아침 루틴에서만 빼기" })
      .click();
    await expect(page.getByText(/비슷한 역할이 여러 개예요/)).toHaveCount(0);
    await expect(
      page.getByRole("list", { name: "내 제품 목록" }).getByRole("listitem"),
    ).toHaveCount(2);
    await layout(page);
    await page.getByRole("heading", { name: "아침 루틴", exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`routine-populated-${width}.png`) });
    expect(saves).toEqual([]);
  });
}

test("member explicitly copies a trial plan, saves to account and reloads from another browser", async ({
  page,
  context,
  browser,
  baseURL,
}, info) => {
  await page.goto("/routine");
  await addProduct(page, "내 토너", "TONER");
  const card = await productCard(page, "내 토너");
  await card.getByRole("button", { name: "아침에 배치" }).click();
  await page.getByRole("list", { name: "아침 제품 사용 순서" }).getByRole("checkbox").check();
  await page.getByLabel("느낌 메모 (선택 · 500자)").fill("체험 메모는 자동 이전하지 않음");
  await page.getByRole("button", { name: "느낌 메모 체험에 반영" }).click();
  await login(context, baseURL);
  await page.reload();
  await expect(page.getByRole("heading", { name: "로그인 계정에 저장하는 루틴" })).toBeVisible();
  await expect(page.getByRole("list", { name: "내 제품 목록" }).getByRole("listitem")).toHaveCount(
    0,
  );
  const before = routineResponseSchema.parse(
    await (await page.request.get("/api/v1/routine")).json(),
  ).data;
  expect(before.plan.products).toHaveLength(0);
  await page.getByRole("button", { name: "체험 제품·배치를 계정에 저장" }).click();
  await expect(page.getByRole("list", { name: "내 제품 목록" }).getByRole("listitem")).toHaveCount(
    1,
  );
  await expect(
    page.getByRole("list", { name: "아침 제품 사용 순서" }).getByRole("checkbox"),
  ).not.toBeChecked();
  await expect(page.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue("");
  await page.getByLabel("느낌 메모 (선택 · 500자)").fill("계정에 저장한 느낌");
  await page.getByRole("button", { name: "느낌 메모 계정에 저장" }).click();
  await expect(page.getByRole("status").filter({ hasText: "계정 저장 완료" })).toContainText(
    "느낌 메모",
  );
  const second = await browser.newContext({ baseURL, viewport: { width: 320, height: 900 } });
  try {
    await login(second, baseURL);
    const other = await second.newPage();
    await other.goto("/routine");
    await expect(
      other.getByRole("list", { name: "내 제품 목록" }).getByRole("listitem"),
    ).toContainText("내 토너");
    await expect(other.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue("계정에 저장한 느낌");
    await expect(other.getByRole("button", { name: "체험 제품·배치를 계정에 저장" })).toHaveCount(
      0,
    );
    await layout(other);
    await other.screenshot({ path: info.outputPath("routine-account-320.png") });
  } finally {
    await second.close();
  }
});

test("account failures preserve drafts, pending saves do not duplicate and expired sessions never become trial saves", async ({
  page,
  context,
  baseURL,
}, info) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await login(context, baseURL);
  await page.route("**/api/v1/routine", (route) =>
    route.fulfill({
      status: 503,
      json: {
        success: false,
        error: {
          code: "ROUTINE_UNAVAILABLE",
          message: "루틴을 불러오지 못했어요. 다시 시도해 주세요.",
        },
      },
    }),
  );
  await page.goto("/routine");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("루틴을 불러오지 못했어요");
  await page.screenshot({ path: info.outputPath("routine-load-error-320.png") });
  await page.unroute("**/api/v1/routine");
  await page.getByRole("button", { name: "루틴 다시 불러오기" }).click();
  await addProduct(page, "계정 보습제");
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let posts = 0;
  await page.route("**/api/v1/routine", async (route) => {
    if (route.request().method() === "POST") {
      posts++;
      await gate;
    }
    await route.continue();
  });
  const card = await productCard(page, "계정 보습제");
  await card.getByRole("button", { name: "아침에 배치" }).click();
  await expect(page.getByRole("status").filter({ hasText: "변경을 처리" })).toBeVisible();
  await expect(card.getByRole("button", { name: "저녁에 배치" })).toBeDisabled();
  expect(posts).toBe(1);
  release();
  await expect(
    page.getByRole("list", { name: "아침 제품 사용 순서" }).getByRole("listitem"),
  ).toHaveCount(1);
  await page.unroute("**/api/v1/routine");
  await page.getByLabel("느낌 메모 (선택 · 500자)").fill("작성 중 느낌 메모");
  await page.route("**/api/v1/routine", (route) =>
    route.request().method() === "POST" ? route.abort("failed") : route.continue(),
  );
  await page.getByRole("button", { name: "느낌 메모 계정에 저장" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "저장 결과를 확인하지 못했어요",
  );
  await page.getByRole("main").getByRole("alert").scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("routine-save-error-320.png") });
  await expect(page.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue("작성 중 느낌 메모");
  await page.unroute("**/api/v1/routine");
  await page.getByRole("button", { name: "루틴 다시 불러오기" }).click();
  await expect(page.getByRole("button", { name: "느낌 메모 계정에 저장" })).toBeEnabled();
  await context.clearCookies();
  await page.getByRole("button", { name: "느낌 메모 계정에 저장" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("다시 로그인해 주세요");
  await expect(page.getByRole("heading", { name: "로그인 계정에 저장하는 루틴" })).toBeVisible();
  await expect(page.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue("작성 중 느낌 메모");
});

test("trial storage failure is visible and a user can clear the current tab", async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "miruvia-routine-trial-v1")
        throw new DOMException("Blocked", "QuotaExceededError");
      original.call(this, key, value);
    };
  });
  await page.goto("/routine");
  await addProduct(page, "화면에서만 체험한 제품");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "브라우저 임시 보관을 하지 못했어요",
  );
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "이 탭의 체험 내용 비우기" }).click();
  await expect(page.getByRole("list", { name: "내 제품 목록" }).getByRole("listitem")).toHaveCount(
    0,
  );
});

for (const entry of ["/", "/mypage"])
  test(`routine is reachable from ${entry}`, async ({ page }) => {
    await page.goto(entry);
    await page.getByRole("link", { name: /내 스킨케어 루틴/ }).click();
    await expect(page).toHaveURL(/\/routine$/);
    await expect(page.getByRole("heading", { name: "가진 제품으로, 간단하게" })).toBeVisible();
    await page.getByRole("button", { name: "이전 페이지로 이동" }).click();
    await expect(page).toHaveURL(new RegExp(`${entry}$`));
  });
