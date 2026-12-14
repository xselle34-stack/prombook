import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  server: {
    // Bind to all interfaces so Render (and any tunnel) can reach the port
    host: "0.0.0.0",
    port: Number(process.env["PORT"]) || 5173,
    // Allow any Cloudflare tunnel hostname and localhost
    allowedHosts: [
      "polo-demographic-breaks-ted.trycloudflare.com",
      "localhost",
      // Allow ALL hosts — safe for dev; Render needs this
      "all",
    ],
  },
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    tailwindcss(),
    tanstackStart({
      server: { entry: "server" },
    }),
    react(),
  ],
});
