import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
    include: ["test/**/*.{test,spec}.{ts,tsx}"],
    restoreMocks: true,
    testTimeout: 20_000,
  },
});
