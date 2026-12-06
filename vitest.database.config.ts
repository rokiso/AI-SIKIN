import "dotenv/config";
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
      "server-only": path.resolve(import.meta.dirname, "tests/server-only-stub.ts"),
    },
  },
  test: {
    include: ["tests/database/**/*.test.ts"],
    environment: "node",
    env: {
      CSAT_ENABLED: "1",
      PHOTO_TEST_MODE: "0",
      DIAGNOSTIC_PHOTOS_ENABLED: "1",
      SNAPSHOT_AI_ENABLED: "1",
      S3_VAULT_BUCKET: "sikin-database-tests.invalid",
    },
    fileParallelism: false,
  },
});
