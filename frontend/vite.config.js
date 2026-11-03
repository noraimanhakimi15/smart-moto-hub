import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Forward /api/* to the Flask backend (backend/run.py, default port 5000)
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
