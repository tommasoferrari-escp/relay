import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
    env: { RELAY_DB: "memory", RELAY_MASTER_KEY: "0f".repeat(32), APP_URL: "http://localhost:3210", RELAY_LLM: "off" },
  },
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
});
