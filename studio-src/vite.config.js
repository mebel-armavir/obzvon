import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/obzvon/studio/',
  build: { outDir: '../studio', emptyOutDir: true },
})
