import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    proxy: {
      '/api': {
        target: process.env.VITE_DJANGO_PROXY_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      // API au format PostgREST, fichiers et temps réel du backend Django (client src/lib/backend.ts)
      '/rest': {
        target: process.env.VITE_DJANGO_PROXY_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/storage': {
        target: process.env.VITE_DJANGO_PROXY_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/realtime': {
        target: process.env.VITE_DJANGO_PROXY_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
