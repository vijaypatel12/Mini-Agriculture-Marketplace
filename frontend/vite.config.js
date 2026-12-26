import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The backend's CORS list allows exactly this port, so fail loudly instead of moving to 5174.
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
