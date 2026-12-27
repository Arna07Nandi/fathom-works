import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
    env: { DEMO_MODE: "1", AUTH_SECRET: "test-only-secret-not-for-production" }
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") }
  }
});
