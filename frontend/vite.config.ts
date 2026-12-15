/// <reference types="vitest" />
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // Absolute asset paths: with './' a reload on a nested route such as
  // /media/tmdb/movie/123 requests /media/tmdb/movie/assets/*.js and shows a blank page
  base: '/',
  plugins: [react()],
  // Vercel sets VERCEL in its builds. The desktop app's build must never be one.
  define: { __HOSTED__: JSON.stringify(process.env.VERCEL === '1') },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    watch: {
      usePolling: true,
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/tests/setup.ts',
  }
})
