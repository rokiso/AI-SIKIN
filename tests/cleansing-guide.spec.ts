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
const guide = "/catalog/products/cleansing";
const statePath = `/tmp/sikin-dashboard-fixture-${randomUUID()}.json`;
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
        statePath,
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
    .locator("main a,main button,main summary,main select,main input")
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
  test(`cleansing guide offers sourced choices and keyboard scenarios at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 960 });
    const writes: string[] = [];
    page.on("request", (r) => {
      if (!["GET", "HEAD"].includes(r.method())) writes.push(new URL(r.url()).pathname);
    });
    await page.goto(guide);
    await expect(
      page.getByRole("heading", { name: "더 세게 씻기 전에, 사용법부터", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("모든 사람에게 이중 세안이나 같은 세안 횟수가 필요한 것은 아니에요.", {
        exact: false,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "이름보다 용도와 사용 방식으로 구분해요", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("메이크업 제거용 제품", { exact: true })).toBeVisible();
    await expect(page.getByText("물로 씻어내는 세안용 클렌저", { exact: true })).toBeVisible();
    await expect(page.getByText("각질 제거를 겸한 제품·도구", { exact: true })).toBeVisible();
    await layout(page);
    await page.screenshot({ path: info.outputPath(`cleansing-entry-${width}.png`) });
    await page.getByRole("link", { name: "상황별 살펴보기", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#cleansing-situations")).toBeFocused();
    for (const title of [
      "메이크업 여부를 살펴볼 때",
      "자외선차단제를 사용한 날",
      "운동하거나 땀을 많이 흘린 날",
    ]) {
      const details = page
        .locator("details")
        .filter({ has: page.locator("summary").filter({ hasText: title }) });
      await details.locator("summary").focus();
      await page.keyboard.press("Space");
      await expect(details).toHaveAttribute("open", "");
    }
    await expect(page.locator("#cleansing-habits")).toContainText("미지근한 물");
    await expect(page.locator("#cleansing-habits")).toContainText(
      "정확한 물 온도나 세안 시간을 임의로 정하지 않아요",
    );
    await expect(
      page.getByRole("complementary", { name: "심하거나 계속 불편하다면", exact: true }),
    ).toContainText("의료진에게 상담");
    await layout(page);
    await page.locator("#cleansing-situations").scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`cleansing-situations-${width}.png`) });
    await page
      .getByRole("link", { name: "미국피부과학회(AAD) · 세안 근거", exact: true })
      .first()
      .click();
    await expect(page.locator("#cleansing-source-face")).toBeFocused();
    await expect(page.locator("#cleansing-sources time[datetime='2026-12-02']")).toHaveCount(4);
    for (const url of [
      "https://www.aad.org/public/everyday-care/skin-care-basics/care/face-washing-101",
      "https://www.aad.org/public/diseases/acne/causes/workouts",
      "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/safely-exfoliate-at-home",
      "https://www.mfds.go.kr/brd/m_99/view.do?seq=50049",
    ]) {
      const link = page.locator(`#cleansing-sources a[href="${url}"]`);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    await page.screenshot({ path: info.outputPath(`cleansing-sources-${width}.png`) });
    expect(writes).toEqual([]);
  });
for (const path of ["/catalog/products/guide", "/catalog/products/concerns"])
  test(`cleansing guide is linked from ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole("link", { name: "세안·클렌징 가이드 보기", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${guide}$`));
  });
async function add(page: Page, name: string, kind: string) {
  await page.getByRole("button", { name: "제품 등록하기", exact: true }).click();
  await page.getByLabel("제품명 (필수)").fill(name);
  await page.getByRole("combobox", { name: "제품 종류", exact: true }).selectOption(kind);
  await page.getByRole("button", { name: "제품 등록 완료", exact: true }).click();
  await expect(page.getByRole("form", { name: "제품 등록", exact: true })).toHaveCount(0);
}
test("owned cleanser list has an honest empty state, filters existing products and links back without duplicate records", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 960 });
  const calls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/v1/routine")) calls.push(r.method());
  });
  await page.goto(guide);
  await page.getByRole("link", { name: "루틴에 등록한 내 클렌저 목록", exact: true }).click();
  await expect(page.getByRole("heading", { name: "내 클렌저 목록", exact: true })).toBeFocused();
  const region = page.getByRole("region", { name: "내 클렌저 목록", exact: true });
  await expect(region).toContainText("아직 클렌저로 등록한 제품이 없어요");
  await layout(page);
  await region.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("cleansing-list-empty-320.png") });
  await region.getByRole("link", { name: "기존 보유 제품 등록·수정", exact: true }).click();
  await expect(page.getByRole("heading", { name: /가지고 있는 제품/ })).toBeFocused();
  await add(page, "집에 있는 클렌저", "CLEANSER");
  await add(page, "이미 가진 크림", "MOISTURIZER");
  await add(page, "다른 보유 클렌저", "CLEANSER");
  await page.goto("/routine#routine-cleansers-heading");
  await expect(page.getByRole("heading", { name: "내 클렌저 목록", exact: true })).toBeFocused();
  await region.locator("summary").focus();
  await page.keyboard.press("Enter");
  const list = region.getByRole("list", { name: "내 클렌저 목록", exact: true });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list).toContainText("집에 있는 클렌저");
  await expect(list).not.toContainText("이미 가진 크림");
  await expect(page.getByRole("list", { name: "내 제품 목록" }).getByRole("listitem")).toHaveCount(
    3,
  );
  await layout(page);
  await region.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("cleansing-owned-list-320.png") });
  await region.getByRole("link", { name: "세안·클렌징 가이드 보기", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${guide}$`));
  expect(calls).toEqual([]);
});
test("cleanser list uses only the member's existing products and loses no status or ownership", async ({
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
    product: { name: "내 계정 클렌저", kind: "CLEANSER", startedOn: null, note: "기존 제품" },
  });
  const id = data.plan.products[0].id;
  await mutate({
    type: "cabinet",
    id,
    storage: {
      openedOn: null,
      expiresOn: null,
      periodAfterOpening: null,
      storageNote: "",
      status: "FINISHED",
    },
  });
  await mutate({
    type: "add",
    product: { name: "다른 종류 보습제", kind: "MOISTURIZER", startedOn: null, note: "" },
  });
  const revision = data.revision;
  await page.goto("/routine#routine-cleansers-heading");
  const region = page.getByRole("region", { name: "내 클렌저 목록", exact: true });
  await region.locator("summary").click();
  await expect(region.getByRole("list", { name: "내 클렌저 목록", exact: true })).toContainText(
    "내 계정 클렌저",
  );
  await expect(region).toContainText("사용 완료");
  await expect(region).not.toContainText("다른 종류 보습제");
  const saved = routineResponseSchema.parse(
    await (await page.request.get("/api/v1/routine")).json(),
  ).data;
  expect(saved.plan.products).toHaveLength(2);
  expect(saved.plan.products[0].id).toBe(id);
  expect(saved.revision).toBe(revision);
  expect(saved.plan.products[0].storage?.status).toBe("FINISHED");
  await page.setViewportSize({ width: 320, height: 960 });
  await layout(page);
  await region.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("cleansing-account-list-320.png") });
  const outsider = await browser.newContext({ baseURL });
  const tab = await outsider.newPage();
  await tab.goto("/routine#routine-cleansers-heading");
  await expect(tab.getByRole("region", { name: "내 클렌저 목록", exact: true })).toContainText(
    "아직 클렌저로 등록한 제품이 없어요",
  );
  await expect(tab.getByRole("main")).not.toContainText("내 계정 클렌저");
  await outsider.close();
  await context.clearCookies();
  await page.reload();
  await expect(page.getByRole("main")).not.toContainText("내 계정 클렌저");
});
