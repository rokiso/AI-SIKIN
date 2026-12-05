// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ identity: vi.fn(), issue: vi.fn(), record: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("@/lib/session/identity", () => ({
  readSessionCookies: () => ({}),
  resolveRequestIdentity: mocks.identity,
}));
vi.mock("@/lib/snapshot/service", () => ({
  issueSnapshotUpload: mocks.issue,
  recordSnapshot: mocks.record,
  snapshotView: vi.fn(),
}));
import { POST as issue } from "@/app/api/v1/snapshots/upload-url/route";
import { POST as record } from "@/app/api/v1/snapshots/route";
function request(path: string) {
  return new Request(`https://app.example${path}`, {
    method: "POST",
    headers: { origin: "https://app.example", "content-type": "application/json" },
    body: JSON.stringify({ mimeType: "image/jpeg", fileSizeBytes: 10240 }),
  });
}
beforeEach(() => {
  mocks.identity.mockResolvedValue({ kind: "member", userId: "unit-member" });
  mocks.issue.mockReset().mockResolvedValue({ uploadSessionId: "unit-upload" });
  mocks.record.mockReset();
  vi.stubEnv("PHOTO_TEST_MODE", "1");
  vi.stubEnv("S3_VAULT_BUCKET", "unit-only-private-vault");
});
afterEach(() => vi.unstubAllEnvs());
it("blocks direct member upload and completion while photo test mode is enabled", async () => {
  for (const handler of [issue, record]) {
    const response = await handler(request("/api/v1/snapshots"));
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("SNAPSHOT_PHOTOS_DISABLED");
    expect(response.headers.get("cache-control")).toContain("no-store");
  }
  expect(mocks.issue).not.toHaveBeenCalled();
  expect(mocks.record).not.toHaveBeenCalled();
});
it("still requires member authentication before any write", async () => {
  mocks.identity.mockResolvedValue({ kind: "anonymous" });
  expect((await issue(request("/api/v1/snapshots/upload-url"))).status).toBe(401);
  expect(mocks.issue).not.toHaveBeenCalled();
});
it("keeps missing storage configuration closed even if test mode is unset", async () => {
  vi.stubEnv("PHOTO_TEST_MODE", "0");
  vi.stubEnv("S3_VAULT_BUCKET", "");
  expect((await issue(request("/api/v1/snapshots/upload-url"))).status).toBe(403);
  expect(mocks.issue).not.toHaveBeenCalled();
});
it("allows the authenticated service path after storage mode is explicitly opened", async () => {
  vi.stubEnv("PHOTO_TEST_MODE", "0");
  expect((await issue(request("/api/v1/snapshots/upload-url"))).status).toBe(201);
  expect(mocks.issue).toHaveBeenCalledWith("unit-member", {
    mimeType: "image/jpeg",
    fileSizeBytes: 10240,
  });
});
