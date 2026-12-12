import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import assistantPlugin from './server/assistant-plugin.mjs'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), assistantPlugin()],
  base: './',
  publicDir: false,
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/public/**'] },
  },
})
