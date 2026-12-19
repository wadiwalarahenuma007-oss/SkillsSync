import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function resolveBackendTarget() {
  if (process.env.VITE_PROXY_TARGET) return process.env.VITE_PROXY_TARGET
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url))
    const serverEnvPath = path.resolve(dir, '../server/.env')
    const raw = fs.readFileSync(serverEnvPath, 'utf8')
    const match = raw.match(/^\s*PORT\s*=\s*(\d+)/m)
    if (match?.[1]) return `http://localhost:${match[1]}`
  } catch {
    // Fall back to default SkillSync dev port
  }
  return 'http://localhost:3000'
}

const backendTarget = resolveBackendTarget()

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": {
        target: backendTarget,
        changeOrigin: true,
        secure: false,
      },
      "/uploads": {
        target: backendTarget,
        changeOrigin: true,
        secure: false,
      },
      "/socket.io": {
        target: backendTarget,
        ws: true,
        changeOrigin: true,
        secure: false,
      },
    },
  },
})
