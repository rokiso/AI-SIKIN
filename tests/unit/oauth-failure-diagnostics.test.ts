// @vitest-environment node
import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { authFailure } from "@/lib/auth/response";
import { getOAuthConfiguration } from "@/lib/server-env";
it("returns only fixed invalid field names, never the configured credential values", async () => {
  vi.stubEnv("GOOGLE_CLIENT_ID", "undefined");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "private-test-secret-value");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.com");
  try {
    getOAuthConfiguration("google");
    throw Error("Expected invalid configuration");
  } catch (error) {
    const response = authFailure(error);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.text();
    expect(body).toContain("OAUTH_CONFIGURATION_UNAVAILABLE");
    expect(body).toContain("GOOGLE_CLIENT_ID");
    expect(body).not.toContain("private-test-secret-value");
    expect(body).not.toContain("https://example.com");
  } finally {
    vi.unstubAllEnvs();
  }
});
