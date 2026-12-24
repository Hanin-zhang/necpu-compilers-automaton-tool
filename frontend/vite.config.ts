import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: { output: { manualChunks: {
      flow: ['@xyflow/react'],
      motion: ['motion/react'],
    } } },
  },
  server: {
    proxy: { '/api': process.env.API_TARGET ?? 'http://127.0.0.1:8080' },
  },
  test: { environment: 'jsdom', setupFiles: ['./src/testSetup.ts'] },
})
