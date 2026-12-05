// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const worker = vi.hoisted(() => vi.fn());
vi.mock("@/lib/privacy/deletion-queue", () => ({ processPhotoDeletionQueue: worker }));
import { GET } from "@/app/api/cron/photo-deletions/route";
afterEach(() => {
  vi.unstubAllEnvs();
  worker.mockReset();
});
it("never runs without a configured secret or with a missing, wrong or query-string credential", async () => {
  vi.stubEnv("CRON_SECRET", "");
  expect((await GET(new Request("https://app.test/api/cron/photo-deletions"))).status).toBe(503);
  vi.stubEnv("CRON_SECRET", "c".repeat(64));
  for (const auth of ["", "Bearer wrong"]) {
    expect(
      (
        await GET(
          new Request("https://app.test/api/cron/photo-deletions", {
            headers: { authorization: auth },
          }),
        )
      ).status,
    ).toBe(401);
  }
  expect(
    (
      await GET(
        new Request("https://app.test/api/cron/photo-deletions?token=not-accepted", {
          headers: { authorization: "Bearer " + "c".repeat(64) },
        }),
      )
    ).status,
  ).toBe(401);
  expect(worker).not.toHaveBeenCalled();
});
it("runs the bounded worker for an authenticated scheduler and returns only aggregate results", async () => {
  vi.stubEnv("CRON_SECRET", "c".repeat(64));
  worker.mockResolvedValue({ completed: 2, failed: 1 });
  const r = await GET(
    new Request("https://app.test/api/cron/photo-deletions", {
      headers: { authorization: "Bearer " + "c".repeat(64) },
    }),
  );
  expect(r.status).toBe(200);
  expect(r.headers.get("cache-control")).toContain("no-store");
  expect(await r.json()).toEqual({ success: true, data: { completed: 2, failed: 1 } });
  expect(worker).toHaveBeenCalledWith();
});
