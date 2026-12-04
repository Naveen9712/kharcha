import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Local development: the PHP API runs separately (php -S or Apache). Requests to
// /api/* are proxied to it so the session cookie stays first-party, exactly like
// the Render rewrite rule in production.
const apiTarget = process.env.VITE_DEV_API_TARGET || 'http://127.0.0.1:8080'
const proxy = { '/api': { target: apiTarget, changeOrigin: false } }

// base: './' keeps the build portable — it works from any sub-folder or static host.
export default defineConfig({
  base: './',
  server: { proxy },
  preview: { proxy },
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'charts'
          if (id.includes('node_modules/exceljs')) return 'excel'
          if (id.includes('node_modules/jspdf')) return 'pdf'
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
})
