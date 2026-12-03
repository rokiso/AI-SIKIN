// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ send: vi.fn(), destroy: vi.fn(), available: vi.fn() }));
vi.mock("@/lib/privacy/availability", () => ({ assertPhotoAvailable: state.available }));
vi.mock("@aws-sdk/client-s3", async (original) => {
  const sdk = await original<typeof import("@aws-sdk/client-s3")>();
  return {
    ...sdk,
    S3Client: class {
      send = state.send;
      destroy = state.destroy;
    },
  };
});
import { readPrivateImage, signImageView } from "@/lib/storage/s3-vault";
import { GetObjectCommand } from "@aws-sdk/client-s3";
beforeEach(() => {
  vi.stubEnv("S3_VAULT_BUCKET", "private-test.invalid");
  vi.stubEnv("S3_VAULT_REGION", "ap-northeast-2");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "test-only");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test-only");
  state.send.mockReset();
  state.destroy.mockReset();
  state.available.mockReset();
  state.available.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());
describe("private image binary reader", () => {
  it("refuses both read and signing before storage access when deletion is requested", async () => {
    state.available.mockRejectedValue(new Error("blocked"));
    await expect(readPrivateImage("daily-snapshots/own.jpg")).rejects.toThrow("blocked");
    await expect(signImageView("daily-snapshots/own.jpg")).rejects.toThrow("blocked");
    expect(state.send).not.toHaveBeenCalled();
  });
  it("returns only bounded image bytes and closes the storage client", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    state.send.mockResolvedValue({
      ContentLength: 3,
      ContentType: "image/jpeg",
      Body: { transformToByteArray: async () => bytes },
    });
    expect(await readPrivateImage("daily-snapshots/own.jpg")).toEqual({
      bytes,
      contentType: "image/jpeg",
    });
    expect(state.send.mock.calls[0][0]).toBeInstanceOf(GetObjectCommand);
    expect(state.destroy).toHaveBeenCalledOnce();
  });
  it("rejects non-images and oversize metadata without reading a body", async () => {
    const read = vi.fn();
    for (const item of [
      { ContentLength: 3, ContentType: "text/html" },
      { ContentLength: 11 * 1024 * 1024, ContentType: "image/jpeg" },
    ]) {
      state.send.mockResolvedValue({ ...item, Body: { transformToByteArray: read } });
      await expect(readPrivateImage("daily-snapshots/own.jpg")).rejects.toThrow();
    }
    expect(read).not.toHaveBeenCalled();
    expect(state.destroy).toHaveBeenCalledTimes(2);
  });
});
