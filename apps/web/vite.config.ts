import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Portas por env para rodar uma segunda instância sem mexer na principal (ver CONTRIBUTING).
const apiPort = process.env.SPIRAL_API_PORT?.trim() || "4317";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { "/api": `http://127.0.0.1:${apiPort}` },
  },
});