import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const { SMH_API_PORT = '5000' } = loadEnv(mode, fileURLToPath(new URL('..', import.meta.url)), 'SMH_API_PORT')
  if (!/^\d{1,5}$/.test(SMH_API_PORT)) throw new Error('Invalid SMH_API_PORT')
  return {
    plugins: [react()],
    server: {
      // Forward /api/* to the Flask backend (backend/run.py, default port 5000)
      proxy: {
        '/api': `http://127.0.0.1:${SMH_API_PORT}`,
      },
    },
  }
})
