// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import nock from "nock";
vi.mock("server-only", () => ({}));
import { runStorageCheck } from "@/lib/storage/healthcheck";

afterEach(() => {
  nock.cleanAll();
  nock.enableNetConnect();
  vi.unstubAllEnvs();
});

it("runs the real SDK, signed PUT, metadata reader and permanent deletion over isolated HTTP", async () => {
  nock.disableNetConnect();
  vi.stubEnv("S3_VAULT_BUCKET", "unit-private-vault");
  vi.stubEnv("S3_VAULT_REGION", "ap-southeast-2");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "unit-test-only-key");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "unit-test-only-secret");
  vi.stubEnv("S3_ENDPOINT", "");
  const fixture = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZ8AAAAASUVORK5CYII=",
    "base64",
  );
  const keys: string[] = [];
  const scope = nock("https://unit-private-vault.s3.ap-southeast-2.amazonaws.com");
  for (const prefix of ["raw-faces", "daily-snapshots"]) {
    const path = new RegExp(`^/${prefix}/storage-check-[a-f0-9-]+\\.png$`);
    scope
      .put(path)
      .query(true)
      .matchHeader("x-amz-server-side-encryption", "AES256")
      .reply(async function (request: Request) {
        keys.push(new URL(request.url).pathname.slice(1));
        expect(Buffer.from(await request.arrayBuffer())).toEqual(fixture);
        return [200, "", { ETag: '"01234567890123456789012345678901"' }];
      });
    scope
      .head(path)
      .query(true)
      .reply(200, "", {
        "Content-Length": String(fixture.length),
        "Content-Type": "image/png",
        "x-amz-server-side-encryption": "AES256",
        ETag: '"01234567890123456789012345678901"',
      });
    scope
      .get(path)
      .query(true)
      .reply(200, fixture, {
        "Content-Length": String(fixture.length),
        "Content-Type": "image/png",
      });
    scope
      .get("/")
      .query({ versioning: "" })
      .reply(200, '<VersioningConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/"/>');
    scope
      .post("/")
      .query({ delete: "" })
      .reply(async function (request: Request) {
        const key = keys.at(-1)!;
        expect(await request.text()).toContain(key);
        return [
          200,
          `<DeleteResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Deleted><Key>${key}</Key></Deleted></DeleteResult>`,
        ];
      });
    scope
      .get("/")
      .query((query) => query["list-type"] === "2" && query.prefix === keys.at(-1))
      .reply(
        200,
        '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><IsTruncated>false</IsTruncated></ListBucketResult>',
      );
  }
  const result = await runStorageCheck();
  expect(result, JSON.stringify(result) + nock.pendingMocks().join("\n")).toMatchObject({
    status: "PASS",
    checkedPrefixes: ["raw-faces", "daily-snapshots"],
    cleanupComplete: true,
  });
  expect(keys).toHaveLength(2);
  expect(nock.isDone()).toBe(true);
});
