import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))
// npm run dev sets PREMISA_PORT from DEFAULT_PORT in src/server/listen.ts.
const port = process.env.PREMISA_PORT ?? '4319'
const sessionToken = process.env.PREMISA_TOKEN

export default defineConfig({
  root: 'src/ui',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.join(root, 'src/ui') },
  },
  server: {
    host: '127.0.0.1',
    ...(sessionToken ? { open: `/?token=${encodeURIComponent(sessionToken)}` } : {}),
    proxy: {
      '/api': `http://127.0.0.1:${port}`,
    },
  },
  build: {
    outDir: path.join(root, 'dist/ui'),
    emptyOutDir: true,
  },
})
