// Renderer-only build prerequisite for the Android port.
// This does not provide an Android IPC backend and is NOT a runnable APK.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
export default defineConfig({
  base: './',
  plugins: [tailwindcss(), react()],
  publicDir: 'public',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { outDir: 'dist-android-renderer', emptyOutDir: true },
})
