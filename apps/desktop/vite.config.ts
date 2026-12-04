import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";

export default defineConfig({
  root: resolve(__dirname, "src/renderer"),
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: "~", replacement: resolve(__dirname, "src/renderer") },
      {
        find: /^lucide$/,
        replacement: resolve(__dirname, "node_modules/lucide/dist/esm/lucide/src/lucide.js"),
      },
    ],
  },
  build: {
    outDir: resolve(__dirname, "dist-renderer"),
    emptyOutDir: true,
    target: "chrome130",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "react";
          if (id.includes("@base-ui")) return "base-ui";
          if (id.includes("lucide") || id.includes("morphicons")) return "icons";
          return "vendor";
        },
      },
    },
  },
  server: { port: 5173, strictPort: true },
});
