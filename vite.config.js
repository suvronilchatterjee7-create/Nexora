import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import nexoraServer from './server/vite-plugin.js'
export default defineConfig({ plugins: [react(), nexoraServer()], server: { watch: { ignored: ['**/.data/**'] } }, resolve: { alias: { framer: fileURLToPath(new URL('./site/framer.js', import.meta.url)) } } })
