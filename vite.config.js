import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  root: "web",
  plugins: [vue()],
  build: { outDir: "../dist", emptyOutDir: true },
  // 開發時 /api 交給 wrangler dev（npm run dev:api）處理
  server: { proxy: { "/api": "http://localhost:8787" } }
});
