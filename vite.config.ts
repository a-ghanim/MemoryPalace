import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import path, { dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig({
  // The Worker and its settings come from cloudflare.config.ts; `cf dev`, `cf build` and `cf deploy` run this.
  plugins: [react(), cloudflare()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "client", "src"),
      "@shared": path.resolve(__dirname, "shared"),
    },
  },
  // Served and built as they are, at the top of the site: robots.txt, the icons, the sample room.
  publicDir: "client/public",
  server: {
    port: 5012,
    // Vite serves the project's files by path. Keep the secrets file out; the rest are Vite's defaults.
    fs: { deny: [".env", ".env.*", ".dev.vars", "*.{crt,pem}", "**/.git/**"] },
  },
});
