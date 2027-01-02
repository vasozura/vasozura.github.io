import { defineConfig } from "vite";

// Build the draft separately so it cannot change the existing app's lazy chunk graph.
// The standard site build must run first; preserve that output.
export default defineConfig({
  base: "/",
  build: {
    target: "es2020",
    emptyOutDir: false,
    rollupOptions: { input: { clips: "clips/index.html" } },
  },
});
