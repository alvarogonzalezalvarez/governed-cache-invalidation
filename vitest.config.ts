import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["tests/{unit,contract,evals}/**/*.test.ts"] },
});
