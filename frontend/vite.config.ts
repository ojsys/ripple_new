import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// Built assets are served by Django from /static/spa/ (see templates/spa.html).
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/static/spa/' : '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    origin: 'http://localhost:5173',
    cors: true,
  },
  build: {
    outDir: '../static/spa',
    emptyOutDir: true,
    manifest: 'manifest.json',
    rollupOptions: {
      input: 'src/main.tsx',
      output: {
        // React, the router and TanStack Query change rarely: their own chunk stays cached across deploys.
        manualChunks: (id) => (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|@tanstack)\//.test(id) ? 'vendor' : undefined),
      },
    },
  },
}))
