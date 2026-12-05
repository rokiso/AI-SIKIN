import { defineConfig } from "@playwright/test";
import base from "./playwright.core.config";
export default defineConfig({
  ...base,
  testMatch: ["member-photo-release.spec.ts"],
  projects: [
    {
      name: "member-photo-release",
      use: { baseURL: "http://localhost:3100", trace: "off", video: "off" },
    },
  ],
  webServer: [
    {
      command:
        "node --import ./tests/fixtures/core-provider-preload.mjs node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100",
      url: "http://localhost:3100",
      reuseExistingServer: false,
      timeout: 30000,
      env: {
        CORE_E2E_MOCKS: "1",
        NODE_OPTIONS: "",
        PHOTO_TEST_MODE: "0",
        DIAGNOSTIC_PHOTOS_ENABLED: "0",
        SNAPSHOT_AI_ENABLED: "0",
        AI_LIVE_ENABLED: "0",
        AI_API_KEY: "core-e2e-dummy-key",
        // Provider keys deliberately present: the release gate must still block AI.
        SNAPSHOT_AI_API_KEY: "test-only-do-not-send",
        SNAPSHOT_AI_MODEL: "test-only",
        S3_ENDPOINT: "https://core-vault.invalid",
        S3_VAULT_BUCKET: "sikin-core-test.invalid",
        S3_VAULT_REGION: "ap-southeast-2",
        AWS_ACCESS_KEY_ID: "core-e2e-dummy",
        AWS_SECRET_ACCESS_KEY: "core-e2e-dummy-secret",
        ACCOUNT_DELETION_ENABLED: "1",
        CRON_SECRET: "member-photo-local-only-scheduler-secret-64-characters-not-production",
        PROCEDURE_CATALOG_SOURCE: "published",
        SNAPSHOT_MILESTONES_ENABLED: "0",
        CONSENT_TRUSTED_IP_HEADER: "",
      },
    },
  ],
});
