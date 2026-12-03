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
const accountSchema = z.object({
  token: z.string(),
  memberId: z.string(),
  expiredToken: z.string(),
});
const dataSchema = z.object({
  photoId: z.uuid(),
  foreignId: z.uuid(),
  uploadId: z.uuid(),
  date: z.string(),
  otherToken: z.string(),
});
let fixture: z.infer<typeof accountSchema> & z.infer<typeof dataSchema>;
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
  );
}
test.beforeEach(() => {
  const account = accountSchema.parse(command("initialize"));
  fixture = { ...account, ...dataSchema.parse(command("privacy")) };
});
test.afterEach(() => command("cleanup"));
async function login(context: BrowserContext, baseURL: string | undefined, token = fixture.token) {
  if (!baseURL) throw Error("Local URL missing");
  await context.addCookies([
    { name: "app_session_token", value: token, url: baseURL, httpOnly: true, sameSite: "Lax" },
  ]);
}
async function open(page: Page) {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "내 사진과 기록, 내가 관리해요" })).toBeVisible();
}
async function select(page: Page) {
  const radio = page.getByRole("radio", { name: new RegExp(fixture.photoId.slice(-6)) });
  await expect(radio).toBeEnabled();
  await radio.focus();
  await page.keyboard.press("Space");
  await expect(radio).toBeChecked();
}
async function preview(page: Page) {
  await page.bringToFront();
  await page.getByRole("button", { name: "선택한 대상의 삭제 범위 확인" }).click();
  await expect(page.getByRole("heading", { name: "삭제 전 실제 범위 확인" })).toBeFocused();
}
async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page
      .locator("main a, main button, main input, main select, main summary")
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => n.getClientRects().length && !n.classList.contains("sr-only"))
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
  test(`selected scope is explicit, cancel is harmless and failed deletion remains blocked at ${width}px`, async ({
    page,
    context,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(context, baseURL);
    await open(page);
    await select(page);
    await expect(page.getByRole("button", { name: "확인한 범위로 삭제 요청" })).toHaveCount(0);
    await preview(page);
    const scope = page.getByRole("region", { name: "삭제 전 실제 범위 확인" });
    await expect(scope).toContainText("사진 원본만 삭제");
    await expect(scope).toContainText("연결된 일일 기록·문진/분석 기록 1개");
    await expect(scope).toContainText("텍스트 1개");
    await expect(scope).toContainText("루틴 제품·사용 체크");
    await expect(page.getByRole("button", { name: "확인한 범위로 삭제 요청" })).toBeDisabled();
    await layout(page);
    let deletes = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && new URL(r.url()).pathname === "/api/v1/privacy/photos")
        deletes++;
    });
    await page.getByRole("button", { name: "삭제 취소", exact: true }).click();
    expect(deletes).toBe(0);
    await preview(page);
    await page
      .getByRole("checkbox", { name: "선택한 대상과 삭제·유지되는 범위를 확인했어요" })
      .check();
    await page.getByRole("button", { name: "확인한 범위로 삭제 요청" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("삭제가 완료되지 않았어요");
    await expect(page.getByRole("region", { name: "대기 중인 삭제" })).toContainText(
      fixture.photoId.slice(-6),
    );
    await expect(
      page.getByRole("radio", { name: new RegExp(fixture.photoId.slice(-6)) }),
    ).toBeDisabled();
    expect(
      (
        await context.request.get(`${baseURL}/api/v1/privacy/photos/${fixture.photoId}/image`)
      ).status(),
    ).toBe(410);
    const raw = await (
      await context.request.get(`${baseURL}/api/v1/privacy/photos?kind=SNAPSHOT`)
    ).text();
    expect(raw).not.toMatch(/s3Key|X-Amz|daily-snapshots|다른 계정/);
    const before = await (await context.request.get(`${baseURL}/api/v1/consultation`)).json();
    expect(before.data.note.fields.questions).toBe("상담 노트에 남길 질문");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "이 범위의 삭제 다시 시도" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("삭제가 완료되지 않았어요");
    await page.getByRole("button", { name: "목록과 처리 상태 다시 확인" }).click();
    await expect(page.getByRole("region", { name: "대기 중인 삭제" })).toContainText(
      "사진 원본만 삭제",
    );
    await layout(page);
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: `/tmp/privacy-failure-${width}.png`, fullPage: true });
  });
test("guest information is honest and entry links work without private inventory requests", async ({
  page,
}) => {
  const reads: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/v1/privacy")) reads.push(r.url());
  });
  await open(page);
  await expect(
    page.getByRole("heading", { name: "내 사진 관리는 로그인 후 이용해요" }),
  ).toBeVisible();
  await expect(page.locator("main")).toContainText("확정된 보관 기간");
  await expect(page.getByRole("radio")).toHaveCount(0);
  expect(reads).toEqual([]);
  await layout(page);
  for (const path of ["/mypage", "/snapshot", "/consultation"]) {
    await page.goto(path);
    await page.getByRole("link", { name: "개인정보·사진 관리", exact: true }).click();
    await expect(page).toHaveURL(/\/privacy$/);
  }
});
test("broader scope is separately previewed and completion is shown only for an explicit successful receipt", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  await open(page);
  await select(page);
  await page.getByRole("radio", { name: "사진과 연결된 기록 함께 삭제", exact: true }).check();
  await preview(page);
  await expect(page.getByRole("region", { name: "삭제 전 실제 범위 확인" })).toContainText(
    "기록 1개도 삭제해요",
  );
  let finished = false;
  await page.route("**/api/v1/privacy/photos", async (r) => {
    if (r.request().method() === "POST") {
      finished = true;
      await r.fulfill({
        json: {
          success: true,
          data: { accountId: fixture.memberId, deleted: true, jobId: randomUUID() },
        },
      });
    } else await r.continue();
  });
  await page
    .getByRole("checkbox", { name: "선택한 대상과 삭제·유지되는 범위를 확인했어요" })
    .check();
  await page.getByRole("button", { name: "확인한 범위로 삭제 요청" }).click();
  await expect(
    page
      .locator("main")
      .getByRole("status")
      .filter({ hasText: "저장소 삭제와 기록 처리가 완료됐어요" }),
  ).toBeVisible();
  expect(finished).toBe(true);
});
test("read and uncertain-write failures never become successful deletion or an empty list", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  await page.route("**/api/v1/privacy/photos?*", (r) =>
    r.fulfill({
      status: 503,
      json: {
        success: false,
        error: { code: "PRIVACY_UNAVAILABLE", message: "내 목록 확인 실패" },
      },
    }),
  );
  await open(page);
  await expect(page.locator("main").getByRole("alert")).toContainText("내 목록 확인 실패");
  await expect(page.getByText("이 목록에 저장된 사진이 없어요.", { exact: false })).toHaveCount(0);
  await page.unroute("**/api/v1/privacy/photos?*");
  await page.getByRole("button", { name: "목록과 처리 상태 다시 확인" }).click();
  await select(page);
  await preview(page);
  await page.route("**/api/v1/privacy/photos", (r) => r.abort());
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "확인한 범위로 삭제 요청" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "처리 결과를 확인하지 못했어요",
  );
  await expect(page.locator("main")).not.toContainText("저장소 삭제와 기록 처리가 완료됐어요");
});
test("foreign targets, changed actors and expired sessions cannot expose or erase records", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  await open(page);
  await select(page);
  const foreign = await context.request.post(`${baseURL}/api/v1/privacy/photos/preview`, {
    headers: { origin: new URL(baseURL!).origin },
    data: {
      expectedAccountId: fixture.memberId,
      target: { kind: "SNAPSHOT", id: fixture.foreignId },
      scope: "PHOTO_ONLY",
    },
  });
  expect(foreign.status()).toBe(404);
  await login(context, baseURL, fixture.otherToken);
  await page.getByRole("button", { name: "선택한 대상의 삭제 범위 확인" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("로그인 계정이 바뀌었어요");
  await expect(
    page.getByRole("radio", { name: new RegExp(fixture.photoId.slice(-6)) }),
  ).toHaveCount(0);
  await login(context, baseURL);
  await page.reload();
  await select(page);
  await login(context, baseURL, fixture.expiredToken);
  await page.getByRole("button", { name: "선택한 대상의 삭제 범위 확인" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("로그인 후");
  await expect(
    page.getByRole("radio", { name: new RegExp(fixture.photoId.slice(-6)) }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })),
  ).not.toContain(fixture.photoId);
});
test("logout removes both tabs' private views and back navigation cannot restore them", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  await open(page);
  await select(page);
  const second = await context.newPage();
  await open(second);
  await expect(
    second.getByRole("radio", { name: new RegExp(fixture.photoId.slice(-6)) }),
  ).toBeVisible();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(page).toHaveURL(/\/mypage$/);
  await expect(second).toHaveURL(/\/mypage$/);
  await open(page);
  await expect(
    page.getByRole("heading", { name: "내 사진 관리는 로그인 후 이용해요" }),
  ).toBeVisible();
  expect(
    (
      await context.request.get(`${baseURL}/api/v1/privacy/photos/${fixture.photoId}/image`)
    ).status(),
  ).toBe(401);
  await page.goBack();
  await expect(page.locator("main")).not.toContainText(fixture.photoId.slice(-6));
  await second.close();
});

test("deletion hides an already open photo in another tab without dropping an unsaved consultation draft", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  await open(page);
  await select(page);
  const review = await context.newPage();
  await review.route("**/api/v1/privacy/photos/*/image", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#dddddd"/></svg>',
    }),
  );
  await review.goto("/snapshot/review");
  const image = review.getByRole("img", { name: new RegExp(fixture.date) });
  await expect(image).toBeVisible();
  const note = await context.newPage();
  await note.goto("/consultation");
  await note
    .getByLabel("궁금한 점 · 상담에서 물어볼 질문", { exact: true })
    .fill("다른 탭에서 작성 중인 질문");
  await preview(page);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "확인한 범위로 삭제 요청" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("삭제가 완료되지 않았어요");
  await expect(image).toHaveCount(0);
  await expect(
    review.getByText("사진 정보가 변경되어 표시를 멈췄어요.", { exact: false }),
  ).toBeVisible();
  await expect(note.getByLabel("궁금한 점 · 상담에서 물어볼 질문", { exact: true })).toHaveValue(
    "다른 탭에서 작성 중인 질문",
  );
  await review.setViewportSize({ width: 320, height: 900 });
  await review.goto("/snapshot");
  await expect(
    review.getByText("사진 삭제를 요청해 표시하지 않아요. 날짜와 기록은 남아 있어요.", {
      exact: true,
    }),
  ).toBeVisible();
  await layout(review);
  await review.close();
  await note.close();
});

test("a late consent response cannot refill private state after an account change", async ({
  page,
  context,
  baseURL,
}) => {
  await login(context, baseURL);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reached = () => {};
  const started = new Promise<void>((resolve) => {
    reached = resolve;
  });
  await page.route("**/api/v1/privacy/consent", async (route) => {
    reached();
    await gate;
    await route.fulfill({
      json: {
        success: true,
        data: {
          accountId: fixture.memberId,
          terms: null,
          status: {
            consentType: "BIOMETRIC_FACE_DATA",
            hasValidConsent: true,
            requiresReconsent: false,
            activeVersion: "synthetic-private-version",
            consentedVersion: "synthetic-private-version",
            consentedAt: "2020-01-02T00:00:00Z",
          },
        },
      },
    });
  });
  await open(page);
  await select(page);
  await started;
  await login(context, baseURL, fixture.otherToken);
  await page.getByRole("button", { name: "선택한 대상의 삭제 범위 확인" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("로그인 계정이 바뀌었어요");
  const delivered = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/v1/privacy/consent",
  );
  release();
  await delivered;
  await expect(page.locator("main")).not.toContainText("synthetic-private-version");
  await expect(
    page.getByRole("radio", { name: new RegExp(fixture.photoId.slice(-6)) }),
  ).toHaveCount(0);
});
