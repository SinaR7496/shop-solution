import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    setupFiles: ["./tests/setup.ts"],
    // Database tests share one disposable database and reset its rows, so
    // their files must not run at the same time.
    fileParallelism: !process.env.ADMIN_IDENTITY_TEST_DATABASE_URL,
  },
});
