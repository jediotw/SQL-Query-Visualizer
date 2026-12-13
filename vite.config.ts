import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command }) => ({
  // Relative asset paths let the same build work at a domain root (Vercel)
  // and under a repository subpath (GitHub Pages).
  base: command === 'build' ? './' : '/',
  plugins: [react()],
  server: { port: 5173 },
  build: {
    chunkSizeWarningLimit: 4500,
  },
}))
