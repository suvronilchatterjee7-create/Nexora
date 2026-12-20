import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
export default defineConfig({ plugins: [react()], resolve: { alias: { framer: fileURLToPath(new URL('./site/framer.js', import.meta.url)) } } })
