import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The Worker serves ../static as its asset directory. The build writes the SPA
// shell and hashed assets there, leaving the reference JSON and icons in place.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    outDir: "../static",
    emptyOutDir: false,
    assetsDir: "assets",
  },
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/export-json": "http://127.0.0.1:8787",
      "/bulk": "http://127.0.0.1:8787",
      "/facility-detail.json": "http://127.0.0.1:8787",
      "/us-states.json": "http://127.0.0.1:8787",
    },
  },
})
