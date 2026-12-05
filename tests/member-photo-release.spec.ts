import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { z } from "zod";
import { jpeg } from "./fixtures/album-browser";
import { syntheticCamera } from "./fixtures/camera-browser";
test.use({ trace: "off" });
test.describe.configure({ mode: "serial" });
let path: string, otherPath: string;
let actor: { token: string; userId: string }, other: { token: string; userId: string };
const actorSchema = z.object({ token: z.string(), userId: z.string() });
function fixture(action: string, state = path): unknown {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "tests/fixtures/snapshot-data.ts",
        action,
        state,
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ),
  );
}
test.beforeEach(() => {
  path = `/tmp/sikin-snapshot-test-${randomUUID()}.json`;
  otherPath = `/tmp/sikin-snapshot-test-${randomUUID()}.json`;
  actor = actorSchema.parse(fixture("initialize-member"));
  other = actorSchema.parse(fixture("initialize", otherPath));
});
test.afterEach(() => {
  fixture("cleanup", otherPath);
  fixture("cleanup");
});

for (const width of [320, 1280])
  test(`member recording, separate consent, private image and failed-delete retry at ${width}px`, async ({
    page,
    context,
    baseURL,
    browser,
  }, info) => {
    test.setTimeout(120000);
    const base = baseURL!;
    await page.setViewportSize({ width, height: 950 });
    await context.addCookies([
      { name: "app_session_token", value: actor.token, url: base, httpOnly: true, sameSite: "Lax" },
    ]);
    await syntheticCamera(page);
    let uploadCalls = 0;
    await context.route("https://core-vault.invalid/**", async (route) => {
      const request = route.request();
      if (request.method() !== "PUT") return route.abort();
      uploadCalls++;
      expect(request.headers()["x-amz-server-side-encryption"]).toBe("AES256");
      const response = await page.request.post("http://127.0.0.1:3101/object", {
        headers: { "x-object-path": new URL(request.url()).pathname },
        data: request.postDataBuffer()!,
      });
      expect(response.ok()).toBe(true);
      const { etag } = await response.json();
      return route.fulfill({
        status: 200,
        headers: {
          ETag: etag,
          "Access-Control-Allow-Origin": base,
          "Access-Control-Expose-Headers": "ETag",
        },
      });
    });
    await page.goto("/diagnostic");
    await expect(page.getByRole("heading", { name: "사진 선택을 체험해 보세요" })).toBeVisible();
    const headers = { origin: base };
    const diagnostic = await context.request.post(`${base}/api/v1/diagnostics/upload-url`, {
      headers,
      data: { mimeType: "image/jpeg", fileSizeBytes: 10240 },
    });
    expect(diagnostic.status()).toBe(403);
    expect((await diagnostic.json()).error.code).toBe("DIAGNOSTIC_PHOTOS_DISABLED");
    expect(
      (
        await context.request.post(`${base}/api/v1/snapshots/upload-url`, {
          headers,
          data: { mimeType: "image/jpeg", fileSizeBytes: 10240 },
        })
      ).status(),
    ).toBe(403);
    await page.goto("/snapshot");
    await expect(page.getByRole("heading", { name: "작은 변화를 한 장씩" })).toBeVisible();
    await page.getByRole("button", { name: "카메라로 촬영하기", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => window.cameraFacings)).toEqual([]);
    await expect(dialog.getByRole("checkbox")).toHaveCount(2);
    await expect(dialog.getByRole("button", { name: "동의하고 계속하기" })).toBeDisabled();
    await dialog.getByRole("checkbox").nth(0).check();
    await expect(dialog.getByRole("button", { name: "동의하고 계속하기" })).toBeDisabled();
    expect(
      (
        await context.request.post(`${base}/api/v1/consents`, {
          headers,
          data: {
            consentType: "BIOMETRIC_FACE_DATA",
            termsVersion: "member-photos-2026-12-04-v1",
            isAgreed: true,
          },
        })
      ).status(),
    ).toBe(400);
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: "카메라로 촬영하기", exact: true }),
    ).toBeFocused();
    const image = await jpeg(page);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "앨범에서 선택하기", exact: true }).click();
    await (await chooser).setFiles(image);
    await expect(dialog).toBeVisible();
    expect(uploadCalls).toBe(0);
    await expect(page.getByAltText("등록할 스냅샷 미리보기")).toHaveCount(0);
    await expect(dialog.getByRole("checkbox").nth(0)).not.toBeChecked();
    await dialog.getByRole("checkbox").nth(0).check();
    await dialog.getByRole("checkbox").nth(1).check();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: info.outputPath(`member-photo-consent-${width}.png`),
      fullPage: true,
    });
    await dialog.getByRole("button", { name: "동의하고 계속하기" }).click();
    await expect(dialog).not.toBeVisible();
    await expect.poll(() => uploadCalls).toBe(1);
    await expect(page.locator("main")).toContainText("사진의 피부 상태를 판정하지 않았습니다");
    const today = await (await context.request.get(`${base}/api/v1/snapshots/today`)).json();
    expect(today.data.snapshot.conditions).toBeNull();
    const id = today.data.snapshot.id as string;
    const photoUrl = `${base}/api/v1/privacy/photos/${id}/image`;
    const ownImage = await context.request.get(photoUrl);
    expect(ownImage.status()).toBe(200);
    expect(ownImage.headers()["cache-control"]).toContain("no-store");
    const inspector = z
      .object({
        snapshots: z.number(),
        consents: z.array(z.object({ sensitiveAgreed: z.boolean(), overseasAgreed: z.boolean() })),
      })
      .parse(fixture("inspect-member"));
    expect(inspector).toEqual({
      snapshots: 1,
      consents: [{ sensitiveAgreed: true, overseasAgreed: true }],
    });
    const outsider = await browser.newContext();
    await outsider.addCookies([
      { name: "app_session_token", value: other.token, url: base, httpOnly: true, sameSite: "Lax" },
    ]);
    expect((await outsider.request.get(photoUrl)).status()).toBe(404);
    await outsider.close();
    await page.goto("/privacy");
    await expect(page.getByRole("radio", { name: new RegExp(id.slice(-6)) })).toBeEnabled();
    await page.getByRole("radio", { name: new RegExp(id.slice(-6)) }).check();
    await page.getByRole("button", { name: "삭제하기" }).click();
    await expect(page.getByRole("heading", { name: "이 사진을 삭제할까요?" })).toBeFocused();
    await page.getByRole("checkbox", { name: "선택한 삭제 범위를 확인했어요" }).check();
    await page.getByRole("button", { name: "삭제 요청하기" }).click();
    // A valid PUT is queued, never falsely called erased. No second user action.
    await expect(page.getByRole("heading", { name: /삭제 예약됨/ })).toBeVisible();
    expect((await context.request.get(photoUrl)).status()).toBe(410);
    await page.screenshot({
      path: info.outputPath(`member-photo-queued-${width}.png`),
      fullPage: true,
    });
    fixture("expire-photo-links");
    await page.request.post("http://127.0.0.1:3101/fail-next-delete");
    if (width === 320) {
      const firstRun = await page.waitForResponse(
        async (r) =>
          r.url().endsWith("/api/v1/privacy/photos") &&
          r.request().method() === "POST" &&
          r.request().postDataJSON().type === "process",
        { timeout: 20000 },
      );
      expect((await firstRun.json()).data).toMatchObject({ completed: 0, failed: 1 });
      expect((await context.request.get(photoUrl)).status()).toBe(410);
      await expect(page.getByRole("heading", { name: /삭제 예약됨/ })).toHaveCount(0, {
        timeout: 25000,
      });
      await expect(page.getByRole("status").filter({ hasText: "삭제가 완료됐어요" })).toBeVisible();
    } else {
      // The authenticated server scheduler completes the exact queued scope
      // even after the user closes the page. No browser session is the worker.
      await page.close();
      const cronUrl = `${base}/api/cron/photo-deletions`;
      expect((await context.request.get(cronUrl)).status()).toBe(401);
      const cronHeaders = {
        authorization:
          "Bearer member-photo-local-only-scheduler-secret-64-characters-not-production",
      };
      const failed = await context.request.get(cronUrl, { headers: cronHeaders });
      expect((await failed.json()).data).toEqual({ completed: 0, failed: 1 });
      expect((await context.request.get(photoUrl)).status()).toBe(410);
      const complete = await context.request.get(cronUrl, { headers: cronHeaders });
      expect((await complete.json()).data).toEqual({ completed: 1, failed: 0 });
      page = await context.newPage();
      await page.goto("/privacy");
      await expect(page.getByRole("heading", { name: /삭제 예약됨/ })).toHaveCount(0);
    }
    expect((await context.request.get(photoUrl)).status()).toBe(410);
    expect((await (await page.request.get("http://127.0.0.1:3101/metrics")).json()).ai).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: info.outputPath(`member-photo-deleted-${width}.png`),
      fullPage: true,
    });
    await page.locator("summary").filter({ hasText: "사진 이용 동의 관리" }).click();
    await page
      .getByRole("checkbox", {
        name: "기존 사진 삭제와 범위가 다름을 확인하고 사진 수집 동의를 철회할게요",
      })
      .check();
    await page.getByRole("button", { name: "사진 수집·국외 처리 동의 철회" }).click();
    await expect(page.locator("main")).toContainText("사진 수집 동의를 철회했어요");
    const withdrawn = z
      .object({
        snapshots: z.number(),
        consents: z.array(z.object({ sensitiveAgreed: z.boolean(), overseasAgreed: z.boolean() })),
      })
      .parse(fixture("inspect-member"));
    expect(withdrawn.consents).toContainEqual({ sensitiveAgreed: false, overseasAgreed: false });
    expect(
      (
        await context.request.post(`${base}/api/v1/snapshots/upload-url`, {
          headers,
          data: { mimeType: "image/jpeg", fileSizeBytes: 10240 },
        })
      ).status(),
    ).toBe(403);
    expect((await context.request.post(`${base}/api/v1/auth/logout`, { headers })).status()).toBe(
      200,
    );
    expect((await context.request.get(photoUrl)).status()).toBe(401);
    await page.reload();
    await expect(page.getByRole("radio")).toHaveCount(0);
  });
