// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  destroy: vi.fn(),
  sign: vi.fn(),
  metadata: vi.fn(),
  erase: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("@aws-sdk/client-s3", async (original) => {
  const sdk = await original<typeof import("@aws-sdk/client-s3")>();
  return {
    ...sdk,
    S3Client: class {
      send = mocks.send;
      destroy = mocks.destroy;
    },
  };
});
vi.mock("@/lib/storage/s3-vault", () => ({
  signImageUpload: mocks.sign,
  readImageMetadata: mocks.metadata,
  deleteImageObjects: mocks.erase,
}));
const token = "unit-test-only-operator-token-1234567890";
const fixture = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZ8AAAAASUVORK5CYII=",
  "base64",
);
function request(body = "{}", authorization = `Bearer ${token}`, extra = {}) {
  return new Request("https://app.example/api/v1/storage/healthcheck", {
    method: "POST",
    headers: { "content-type": "application/json", authorization, ...extra },
    body,
  });
}
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("STORAGE_HEALTHCHECK_TOKEN", token);
  vi.stubEnv("PHOTO_TEST_MODE", "1");
  vi.stubEnv("S3_VAULT_BUCKET", "unit-private-vault");
  vi.stubEnv("S3_VAULT_REGION", "ap-southeast-2");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "test-key-never-real");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test-secret-never-real");
  vi.stubEnv("S3_ENDPOINT", "");
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.sign.mockResolvedValue(
    "https://unit-private-vault.s3.ap-southeast-2.amazonaws.com/fixture?signature=private-test-value",
  );
  mocks.metadata.mockResolvedValue({
    size: fixture.length,
    mimeType: "image/png",
    encryption: "AES256",
    etag: '"01234567890123456789012345678901"',
  });
  mocks.erase.mockResolvedValue(1);
  mocks.fetch.mockImplementation(async () => new Response(null, { status: 200 }));
  mocks.send.mockImplementation(async () => ({
    ContentLength: fixture.length,
    Body: { transformToByteArray: async () => fixture, destroy: vi.fn() },
  }));
  vi.stubGlobal("fetch", mocks.fetch);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("operator storage check boundary", () => {
  it.each(["", "replace-with-placeholder-token-1234567890", "short"])(
    "is disabled for an invalid configured secret",
    async (value) => {
      vi.stubEnv("STORAGE_HEALTHCHECK_TOKEN", value);
      const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
      const response = await POST(request());
      expect(response.status).toBe(404);
      expect(mocks.sign).not.toHaveBeenCalled();
    },
  );
  it.each(["", token, "Bearer wrong-token-value-1234567890123456789"])(
    "denies missing or wrong bearer authentication",
    async (authorization) => {
      const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
      expect((await POST(request("{}", authorization))).status).toBe(401);
      expect(mocks.send).not.toHaveBeenCalled();
      expect(mocks.sign).not.toHaveBeenCalled();
    },
  );
  it.each([{ origin: "https://evil.example" }, { "sec-fetch-site": "cross-site" }])(
    "denies cross-site requests even with the token",
    async (extra) => {
      const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
      expect((await POST(request("{}", `Bearer ${token}`, extra))).status).toBe(403);
      expect(mocks.sign).not.toHaveBeenCalled();
    },
  );
  it("requires photo test mode without changing the setting", async () => {
    vi.stubEnv("PHOTO_TEST_MODE", "0");
    const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
    expect((await POST(request())).status).toBe(409);
    expect(mocks.sign).not.toHaveBeenCalled();
    expect(process.env.PHOTO_TEST_MODE).toBe("0");
  });
  it.each([
    '{"key":"raw-faces/foreign.png"}',
    '{"bucket":"foreign"}',
    '{"image":"user photo"}',
    "invalid",
    " ".repeat(129),
  ])("rejects caller-selected resources and malformed/large bodies", async (body) => {
    const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
    expect((await POST(request(body))).status).toBe(400);
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("returns a private result, verifies both namespaces and limits repeats", async () => {
    const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("vary")).toContain("Authorization");
    expect(response.headers.get("x-storage-check-version")).toBe("2");
    expect(await response.json()).toMatchObject({
      success: true,
      data: {
        status: "PASS",
        checkedPrefixes: ["raw-faces", "daily-snapshots"],
        cleanupComplete: true,
        cleanupPendingKeys: [],
        browserUploadChecked: false,
        userFlowsChecked: false,
      },
    });
    const keys = mocks.sign.mock.calls.map(([key]) => key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^raw-faces\/storage-check-[a-f0-9-]+\.png$/);
    expect(keys[1]).toMatch(/^daily-snapshots\/storage-check-[a-f0-9-]+\.png$/);
    expect(mocks.erase.mock.calls.map(([keys]) => keys[0])).toEqual(keys);
    expect(mocks.fetch.mock.calls[0][1]).toMatchObject({
      method: "PUT",
      headers: { "x-amz-server-side-encryption": "AES256" },
      redirect: "error",
    });
    expect((await POST(request())).status).toBe(429);
    expect(mocks.sign).toHaveBeenCalledTimes(2);
  });
  it("sanitizes configuration failures", async () => {
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("AWS_SECRET_ACCESS_KEY");
    expect(spy).toHaveBeenCalledWith("[storage-healthcheck] Storage check unavailable");
    expect(mocks.sign).not.toHaveBeenCalled();
  });
});

describe("synthetic storage check failure handling", () => {
  it("reports an allowlisted AWS upload code and status, never the error XML", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(
        "<Error><Code>SignatureDoesNotMatch</Code><Message>test-secret-never-real</Message><AWSAccessKeyId>private-test-value</AWSAccessKeyId><StringToSign>private-signature</StringToSign></Error>",
        { status: 403 },
      ),
    );
    const { runStorageCheck } = await import("@/lib/storage/healthcheck");
    const result = await runStorageCheck();
    expect(result).toMatchObject({
      status: "FAIL",
      failure: { code: "SignatureDoesNotMatch", httpStatus: 403 },
      cleanupComplete: true,
    });
    expect(JSON.stringify(result)).not.toMatch(
      /test-secret-never-real|private-test-value|private-signature|Message|StringToSign/,
    );
  });
  it.each([
    "<Code>privateCredential123</Code>",
    "<Error>" + "x".repeat(8200) + "<Code>AccessDenied</Code></Error>",
    "<html>private-test-value</html>",
  ])("bounds and sanitizes unrecognized error bodies", async (body) => {
    mocks.fetch.mockResolvedValue(new Response(body, { status: 403 }));
    const { runStorageCheck } = await import("@/lib/storage/healthcheck");
    const result = await runStorageCheck();
    expect(result.failure).toEqual({ code: "UPLOAD_HTTP_FAILURE", httpStatus: 403 });
    expect(JSON.stringify(result)).not.toMatch(/privateCredential|private-test-value/);
  });
  it("separates cleanup permission failure from the upload signature failure", async () => {
    mocks.fetch.mockResolvedValue(
      new Response("<Error><Code>IncompleteSignature</Code></Error>", { status: 400 }),
    );
    const error = Object.assign(new Error("private-test-value"), {
      name: "AccessDenied",
      $metadata: { httpStatusCode: 403, requestId: "private-request-id" },
    });
    mocks.erase.mockRejectedValue(error);
    const { runStorageCheck } = await import("@/lib/storage/healthcheck");
    const result = await runStorageCheck();
    expect(result).toMatchObject({
      status: "FAIL",
      failure: { code: "IncompleteSignature", httpStatus: 400 },
      cleanupComplete: false,
      cleanupFailures: [{ code: "AccessDenied", httpStatus: 403 }],
    });
    expect(result.cleanupFailures[0].key).toBe(result.cleanupPendingKeys[0]);
    expect(JSON.stringify(result)).not.toMatch(/private-test-value|private-request-id/);
  });
  it("never reflects unknown SDK error names, messages or invalid statuses", async () => {
    mocks.fetch.mockRejectedValue(
      Object.assign(new Error("test-secret-never-real"), {
        name: "private-test-value",
        $metadata: { httpStatusCode: "private-status" },
      }),
    );
    const { runStorageCheck } = await import("@/lib/storage/healthcheck");
    const result = await runStorageCheck();
    expect(result.failure).toEqual({ code: "UNCLASSIFIED_FAILURE", httpStatus: null });
    expect(JSON.stringify(result)).not.toMatch(
      /private-test-value|test-secret-never-real|private-status/,
    );
  });
  it("cleans up a PUT whose outcome is unknown, and reports no false pass", async () => {
    mocks.fetch.mockRejectedValue(new Error("private-test-value test-secret-never-real"));
    const { runStorageCheck } = await import("@/lib/storage/healthcheck");
    const result = await runStorageCheck();
    expect(result).toMatchObject({
      status: "FAIL",
      failedStage: "raw-faces:upload",
      cleanupComplete: true,
    });
    expect(mocks.erase).toHaveBeenCalledOnce();
    expect(JSON.stringify(result)).not.toContain("private-test-value");
    expect(JSON.stringify(result)).not.toContain("test-secret-never-real");
  });
  it("reports cleanup failure and the exact generated fixture, never a successful completion", async () => {
    mocks.erase.mockRejectedValue(new Error("AccessDenied private-test-value"));
    const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
    const response = await POST(request());
    expect(response.status).toBe(503);
    const result = await response.json();
    expect(result).toMatchObject({
      success: false,
      data: { status: "FAIL", failedStage: "raw-faces:delete", cleanupComplete: false },
    });
    expect(result.data.cleanupPendingKeys).toEqual([mocks.sign.mock.calls[0][0]]);
    expect(JSON.stringify(result)).not.toContain("private-test-value");
  });
  it.each(["encryption", "size", "etag"])(
    "fails closed when metadata %s differs",
    async (field) => {
      const base = await mocks.metadata();
      mocks.metadata.mockResolvedValue({ ...base, [field]: undefined });
      const { runStorageCheck } = await import("@/lib/storage/healthcheck");
      expect(await runStorageCheck()).toMatchObject({
        status: "FAIL",
        failedStage: "raw-faces:metadata",
        cleanupComplete: true,
      });
    },
  );
  it("rejects mismatched downloaded bytes and cleans the fixture", async () => {
    mocks.send.mockResolvedValue({
      ContentLength: fixture.length,
      Body: { transformToByteArray: async () => Buffer.from("different") },
    });
    const { runStorageCheck } = await import("@/lib/storage/healthcheck");
    expect(await runStorageCheck()).toMatchObject({
      status: "FAIL",
      failedStage: "raw-faces:read",
      cleanupComplete: true,
    });
  });
  it("refuses custom endpoints before creating fixtures", async () => {
    vi.stubEnv("S3_ENDPOINT", "https://custom.example");
    const { POST } = await import("@/app/api/v1/storage/healthcheck/route");
    expect((await POST(request())).status).toBe(409);
    expect(mocks.sign).not.toHaveBeenCalled();
  });
});
