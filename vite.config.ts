import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    // Set by `npm run demo`, which runs the server beside this one.
    proxy: process.env.DEMO_PORT
      ? Object.fromEntries(["/auth/v1", "/rest/v1", "/functions/v1"].map((p) => [p, `http://127.0.0.1:${process.env.DEMO_PORT}`]))
      : undefined,
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
