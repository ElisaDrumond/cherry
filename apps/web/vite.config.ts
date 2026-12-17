import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(
    mode,
    fileURLToPath(new URL("../..", import.meta.url)),
    "API_",
  );
  const apiPort = env.API_PORT ?? "3000";
  if (
    !/^\d+$/.test(apiPort) ||
    Number(apiPort) < 1 ||
    Number(apiPort) > 65535
  ) {
    throw new Error("API_PORT must be an integer between 1 and 65535.");
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": { target: `http://127.0.0.1:${apiPort}` },
      },
    },
  };
});
