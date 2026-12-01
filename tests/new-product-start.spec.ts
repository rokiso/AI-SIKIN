import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test, type Page, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { z } from "zod";
import { routineResponseSchema } from "@/lib/routine/types";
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
  if (!fixture || !baseURL) throw Error("Missing local fixture");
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
    .locator("main a, main button, main input, main select, main textarea, main summary")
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
async function add(page: Page, name: string, kind = "MOISTURIZER") {
  await page.getByRole("button", { name: "제품 등록하기", exact: true }).click();
  await page.getByLabel("제품명 (필수)").fill(name);
  await page.getByRole("combobox", { name: "제품 종류", exact: true }).selectOption(kind);
  await page.getByRole("button", { name: "제품 등록 완료", exact: true }).click();
  await expect(page.getByRole("form", { name: "제품 등록", exact: true })).toHaveCount(0);
}
for (const width of [320, 1280])
  test(`trial selects owned products without scheduling and shares date and daily feelings at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 960 });
    const writes: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/routine")) writes.push(r.method());
    });
    await page.goto("/routine/start");
    await expect(
      page.getByRole("heading", { name: "아직 등록한 보유 제품이 없어요" }),
    ).toBeVisible();
    await layout(page);
    await page.screenshot({ path: info.outputPath(`new-product-empty-${width}.png`) });
    await page.getByRole("link", { name: "루틴에서 보유 제품 등록하기", exact: true }).click();
    await expect(page.getByRole("heading", { name: /가지고 있는 제품/ })).toBeFocused();
    await add(page, "기존 크림");
    await add(page, "새 크림");
    await add(page, "종류가 다른 앰플", "SERUM");
    const first = page
      .getByRole("list", { name: "내 제품 목록" })
      .getByRole("listitem")
      .filter({ hasText: "기존 크림" });
    await first.locator("summary").click();
    await first.getByRole("button", { name: "아침에 배치", exact: true }).click();
    await page.getByLabel("느낌 메모 (선택 · 500자)").fill("기존 공통 느낌 메모");
    await page.getByRole("button", { name: "느낌 메모 체험에 반영", exact: true }).click();
    await page.getByRole("link", { name: "새 화장품 시작하기", exact: true }).click();
    await expect(page.getByLabel("새로 살펴볼 제품", { exact: true })).toHaveValue("");
    await expect(page.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue("기존 공통 느낌 메모");
    const select = page.getByLabel("새로 살펴볼 제품", { exact: true });
    const id = await select.locator("option").filter({ hasText: "새 크림" }).getAttribute("value");
    if (!id) throw Error("Missing product");
    await select.focus();
    await select.selectOption(id);
    const selected = page.getByRole("region", { name: "새 크림", exact: true });
    await expect(selected.getByText("확인 필요", { exact: true })).toHaveCount(3);
    await expect(selected.getByRole("list", { name: "같은 종류의 기존 루틴 제품" })).toContainText(
      "기존 크림",
    );
    await expect(
      selected.getByRole("list", { name: "같은 종류의 기존 루틴 제품" }),
    ).not.toContainText("종류가 다른 앰플");
    await expect(page.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue("기존 공통 느낌 메모");
    await page.getByRole("button", { name: "사용 시작일·제품 정보 수정", exact: true }).click();
    await expect(select).toBeDisabled();
    await page.getByLabel("사용 시작일 (선택)").fill("2026-01-15");
    await page.screenshot({ path: info.outputPath(`new-product-form-${width}.png`) });
    await page.getByRole("button", { name: "제품 수정 완료", exact: true }).click();
    await expect(page.getByRole("form", { name: "제품 수정", exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "사용 시작일·제품 정보 수정", exact: true }),
    ).toBeFocused();
    await page
      .getByLabel("느낌 메모 (선택 · 500자)")
      .fill("세안 후 당김, 어제와 다른 환경도 있었음");
    await page.getByRole("button", { name: "느낌 메모 체험에 반영", exact: true }).click();
    await layout(page);
    await selected.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`new-product-selected-${width}.png`) });
    await page.getByRole("link", { name: "기존 아침·저녁 루틴 살펴보기", exact: true }).click();
    const am = page.getByRole("region", { name: "아침 루틴", exact: true });
    await expect(am).toContainText("기존 크림");
    await expect(am).not.toContainText("새 크림");
    await expect(page.getByRole("region", { name: "저녁 루틴", exact: true })).not.toContainText(
      "새 크림",
    );
    await expect(page.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue(
      "세안 후 당김, 어제와 다른 환경도 있었음",
    );
    await page.getByRole("link", { name: /내 화장품 보관함 ·/ }).click();
    const card = page
      .getByRole("list", { name: "내 보관함 제품" })
      .getByRole("listitem")
      .filter({ hasText: "새 크림" });
    await card.locator("summary").click();
    await expect(card).toContainText("2026-01-15 · 개봉일과 별개예요.");
    await page.getByRole("link", { name: "새 화장품 시작하기", exact: true }).click();
    await expect(
      page.getByLabel("새로 살펴볼 제품", { exact: true }).locator("option"),
    ).toHaveCount(4);
    expect(writes).toEqual([]);
  });
test("account edits the same product and day, preserves cabinet metadata and refuses expired saves", async ({
  page,
  context,
  baseURL,
  browser,
}, info) => {
  await login(context, baseURL);
  let data = routineResponseSchema.parse(
    await (await page.request.get("/api/v1/routine")).json(),
  ).data;
  const mutate = async (command: unknown) => {
    const response = await page.request.post("/api/v1/routine", {
      headers: { origin: baseURL! },
      data: { revision: data.revision, command },
    });
    expect(response.ok()).toBe(true);
    data = routineResponseSchema.parse(await response.json()).data;
  };
  await mutate({
    type: "add",
    product: {
      name: "계정 보유 크림",
      kind: "MOISTURIZER",
      startedOn: null,
      note: "기존 제품 메모",
    },
  });
  const id = data.plan.products[0].id;
  const storage = {
    openedOn: "2026-01-01",
    expiresOn: null,
    periodAfterOpening: null,
    storageNote: "기존 보관 메모",
    status: "IN_USE",
  };
  await mutate({ type: "cabinet", id, storage });
  await mutate({ type: "note", date: data.today, text: "원래 있던 오늘 메모" });
  await page.setViewportSize({ width: 320, height: 960 });
  await page.goto("/routine/start");
  await page.getByLabel("새로 살펴볼 제품", { exact: true }).selectOption(id);
  await page.getByRole("button", { name: "사용 시작일·제품 정보 수정", exact: true }).click();
  await page.getByLabel("사용 시작일 (선택)").fill("2026-01-15");
  await page.getByRole("button", { name: "제품 수정 완료", exact: true }).click();
  await expect(page.getByRole("form", { name: "제품 수정", exact: true })).toHaveCount(0);
  await page.getByLabel("느낌 메모 (선택 · 500자)").fill("추가로 관찰한 느낌만 기록");
  await page.getByRole("button", { name: "느낌 메모 계정에 저장", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "오늘 느낌 메모를 반영했어요" }),
  ).toBeVisible();
  data = routineResponseSchema.parse(await (await page.request.get("/api/v1/routine")).json()).data;
  expect(data.plan.products).toHaveLength(1);
  expect(data.plan.products[0]).toMatchObject({
    id,
    startedOn: "2026-01-15",
    note: "기존 제품 메모",
    storage,
  });
  expect(data.plan.am).toEqual([]);
  expect(data.plan.pm).toEqual([]);
  expect(data.day.note).toBe("추가로 관찰한 느낌만 기록");
  expect(data.recentNotes.filter((n) => n.date === data.today)).toHaveLength(1);
  await page.screenshot({ path: info.outputPath("new-product-account-320.png") });
  const other = await browser.newContext({ baseURL });
  await login(other, baseURL);
  const tab = await other.newPage();
  await tab.goto("/routine/start");
  await tab.getByLabel("새로 살펴볼 제품", { exact: true }).selectOption(id);
  await expect(tab.getByRole("region", { name: "계정 보유 크림", exact: true })).toContainText(
    "2026-01-15",
  );
  await expect(tab.getByLabel("느낌 메모 (선택 · 500자)")).toHaveValue("추가로 관찰한 느낌만 기록");
  await other.close();
  await page.getByRole("button", { name: "사용 시작일·제품 정보 수정", exact: true }).click();
  await page.getByLabel("사용 시작일 (선택)").fill("2026-01-16");
  await context.clearCookies();
  await page.getByRole("button", { name: "제품 수정 완료", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("로그인");
  await expect(page.getByLabel("사용 시작일 (선택)")).toHaveValue("2026-01-16");
  expect(await page.evaluate(() => Object.values(sessionStorage).join("\n"))).not.toContain(
    "계정 보유 크림",
  );
});
test("unavailable routine offers retry and write failure retains the existing edit draft", async ({
  page,
  context,
  baseURL,
}, info) => {
  await login(context, baseURL);
  await page.route("**/api/v1/routine", (route) =>
    route.fulfill({
      status: 503,
      json: { success: false, error: { code: "ROUTINE_UNAVAILABLE", message: "검증용 읽기 오류" } },
    }),
  );
  await page.goto("/routine/start");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("검증용 읽기 오류");
  await page.unroute("**/api/v1/routine");
  await page.getByRole("button", { name: "루틴 다시 불러오기", exact: true }).click();
  await expect(page.getByRole("heading", { name: "아직 등록한 보유 제품이 없어요" })).toBeVisible();
  await page.getByRole("link", { name: "루틴에서 보유 제품 등록하기", exact: true }).click();
  await add(page, "오류 확인 크림");
  await page.getByRole("link", { name: "새 화장품 시작하기", exact: true }).click();
  const select = page.getByLabel("새로 살펴볼 제품", { exact: true });
  const id = await select
    .locator("option")
    .filter({ hasText: "오류 확인 크림" })
    .getAttribute("value");
  if (!id) throw Error("Missing product");
  await select.selectOption(id);
  await page.getByRole("button", { name: "사용 시작일·제품 정보 수정", exact: true }).click();
  await page.getByLabel("사용 시작일 (선택)").fill("2026-01-15");
  await page.route("**/api/v1/routine", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await page.getByRole("button", { name: "제품 수정 완료", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "저장 결과를 확인하지 못했어요",
  );
  await expect(page.getByLabel("사용 시작일 (선택)")).toHaveValue("2026-01-15");
  await expect(page.getByRole("button", { name: "제품 수정 완료", exact: true })).toBeDisabled();
  await page.setViewportSize({ width: 320, height: 960 });
  await layout(page);
  await page.screenshot({ path: info.outputPath("new-product-write-error-320.png") });
});
test("completed product is visible without reactivation or automatic dates", async ({
  page,
  context,
  baseURL,
}, info) => {
  await login(context, baseURL);
  const response = await page.request.post("/api/v1/routine", {
    headers: { origin: baseURL! },
    data: {
      revision: 0,
      command: {
        type: "add",
        product: { name: "완료한 크림", kind: "MOISTURIZER", startedOn: null, note: "" },
      },
    },
  });
  let data = routineResponseSchema.parse(await response.json()).data;
  const id = data.plan.products[0].id;
  await page.request.post("/api/v1/routine", {
    headers: { origin: baseURL! },
    data: {
      revision: data.revision,
      command: {
        type: "cabinet",
        id,
        storage: {
          openedOn: null,
          expiresOn: null,
          periodAfterOpening: null,
          storageNote: "",
          status: "FINISHED",
        },
      },
    },
  });
  await page.goto("/routine/start");
  await page.getByLabel("새로 살펴볼 제품", { exact: true }).selectOption(id);
  await expect(page.getByText("완료·중단한 제품이에요.", { exact: false })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "사용 시작일·제품 정보 수정", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "보관함에서 상태 살펴보기", exact: true }),
  ).toBeVisible();
  data = routineResponseSchema.parse(await (await page.request.get("/api/v1/routine")).json()).data;
  expect(data.plan.products[0].startedOn).toBeNull();
  expect(data.plan.products[0].storage?.status).toBe("FINISHED");
  expect(data.plan.am).toEqual([]);
  expect(data.plan.pm).toEqual([]);
  await page.setViewportSize({ width: 320, height: 960 });
  await layout(page);
  await page.screenshot({ path: info.outputPath("new-product-inactive-320.png") });
});

test("a product removed in another tab can be replaced after conflict recovery", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  let data = routineResponseSchema.parse(
    await (await page.request.get("/api/v1/routine")).json(),
  ).data;
  for (const name of ["다른 탭에서 지울 크림", "계속 보유한 크림"]) {
    const response = await page.request.post("/api/v1/routine", {
      headers: { origin: baseURL! },
      data: {
        revision: data.revision,
        command: { type: "add", product: { name, kind: "MOISTURIZER", startedOn: null, note: "" } },
      },
    });
    data = routineResponseSchema.parse(await response.json()).data;
  }
  const [removed, remaining] = data.plan.products;
  await page.goto("/routine/start");
  await page.getByLabel("새로 살펴볼 제품", { exact: true }).selectOption(removed.id);
  await page.getByRole("button", { name: "사용 시작일·제품 정보 수정", exact: true }).click();
  await page.getByLabel("사용 시작일 (선택)").fill("2026-01-15");
  const deletion = await page.request.post("/api/v1/routine", {
    headers: { origin: baseURL! },
    data: { revision: data.revision, command: { type: "delete", id: removed.id } },
  });
  expect(deletion.ok()).toBe(true);
  await page.getByRole("button", { name: "제품 수정 완료", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("다른 화면");
  await page.getByRole("button", { name: "루틴 다시 불러오기", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "선택했던 제품을 현재 목록에서 찾지 못했어요",
  );
  const select = page.getByLabel("새로 살펴볼 제품", { exact: true });
  await expect(select).toBeEnabled();
  await select.selectOption(remaining.id);
  await expect(
    page.getByRole("button", { name: "사용 시작일·제품 정보 수정", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("form", { name: "제품 수정", exact: true })).toHaveCount(0);
});
