import path from "node:path";
import { defineConfig } from "vitest/config";

const host = process.env.TEST_DB_HOST ?? "localhost:5432";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: {
    globalSetup: "./tests/setup.ts",
    fileParallelism: false,
    env: {
      DATABASE_URL: `postgres://app_user:localapp@${host}/booking_test`,
      DATABASE_ADMIN_URL: `postgres://postgres:localdev@${host}/booking_test`,
      PAYMENTS_MODE: "fake",
      EMAIL_MODE: "off",
    },
  },
});
