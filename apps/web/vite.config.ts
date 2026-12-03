import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // GitHub Pages serves this project from /sausage/; local dev stays at /.
  base: process.env.GITHUB_ACTIONS === "true" ? "/sausage/" : "/",
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:8787", "/auth": "http://localhost:8787" } },
});
