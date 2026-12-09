/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const recipeServer = `http://127.0.0.1:${process.env.RECIPE_SERVER_PORT ?? 8787}`;

export default defineConfig({
  plugins: [react()],
  server: {
    // The recipe server imports recipes from other sites and keeps them, with photos, in ./data.
    proxy: {
      "/api": recipeServer,
      "/recipe-images": recipeServer,
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // Tests marked "// @vitest-environment node" are for the server, in ./server.
    include: ["src/**/*.test.{ts,tsx}", "server/**/*.test.ts"],
  },
});
