// Runs the same server inside `npm run dev`, with a database saved in the .data folder.
import { createApi } from './api.js'
import { openDatabase } from './db.js'

export default function nexoraServer() {
  return {
    name: 'nexora-server',
    configureServer(vite) {
      let db
      const handle = createApi(async () => (db = await openDatabase({ folder: '.data/nexora' })))
      vite.httpServer?.once('close', () => db?.close().catch(() => {}))
      vite.middlewares.use('/api', async (req, res) => {
        const parts = []
        let size = 0
        for await (const c of req) { size += c.length; if (size > 400_000) { res.statusCode = 413; return res.end() } parts.push(c) }
        const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(parts)
        const answer = await handle(new Request(`http://${req.headers.host}/api${req.url}`, { method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'), body }), { ip: req.socket.remoteAddress })
        res.statusCode = answer.status
        answer.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await answer.arrayBuffer()))
      })
    },
  }
}
