// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const calls = vi.hoisted(() => ({ database: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ getPrisma: calls.database }));
import { isDiagnosticPhotoEnabled, isSnapshotAiEnabled } from "@/lib/server-env";
import { createUpload, completeUpload } from "@/lib/diagnostic/upload-session";
afterEach(() => {
  vi.unstubAllEnvs();
  calls.database.mockReset();
});
it("does not open diagnostic/guest photo collection merely because member recording is opened", async () => {
  vi.stubEnv("PHOTO_TEST_MODE", "0");
  vi.stubEnv("S3_VAULT_BUCKET", "test-only-vault");
  vi.stubEnv("DIAGNOSTIC_PHOTOS_ENABLED", "");
  vi.stubEnv("SNAPSHOT_AI_ENABLED", "");
  expect(isDiagnosticPhotoEnabled()).toBe(false);
  expect(isSnapshotAiEnabled()).toBe(false);
  const guest = { kind: "guest" as const, guestDeviceId: "test-guest" };
  await expect(
    createUpload(guest, { mimeType: "image/png", fileSizeBytes: 10240 }),
  ).rejects.toMatchObject({ code: "DIAGNOSTIC_PHOTOS_DISABLED" });
  await expect(
    completeUpload(guest, "test-id", '"01234567890123456789012345678901"'),
  ).rejects.toMatchObject({ code: "DIAGNOSTIC_PHOTOS_DISABLED" });
  expect(calls.database).not.toHaveBeenCalled();
});
it("requires both explicit diagnostic opt-in and storage mode", () => {
  vi.stubEnv("DIAGNOSTIC_PHOTOS_ENABLED", "1");
  vi.stubEnv("S3_VAULT_BUCKET", "test-only-vault");
  vi.stubEnv("PHOTO_TEST_MODE", "1");
  expect(isDiagnosticPhotoEnabled()).toBe(false);
  vi.stubEnv("PHOTO_TEST_MODE", "0");
  expect(isDiagnosticPhotoEnabled()).toBe(true);
});
