import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // The world geometry is intentionally bundled so the app works fully offline.
  build: {
    chunkSizeWarningLimit: 1200,
  },
  server: {
    host: true,
  },
})
