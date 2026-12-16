import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [cloudflare()],
  publicDir: "dist",
  build: { outDir: ".cloudflare/site" },
});
