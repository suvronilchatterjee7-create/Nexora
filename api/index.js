// The server as a Vercel function. vercel.json sends every /api/... address here.
import { createApi } from '../server/api.js'
import { openDatabase, databaseUrl } from '../server/db.js'

const handle = createApi(() => (databaseUrl() ? openDatabase() : null))
const run = (request) => {
  const url = new URL(request.url), path = url.searchParams.get('path')
  if (path !== null) { url.pathname = `/api/${path}`; url.search = '' }
  // Vercel sets this header itself, so a visitor cannot fake it.
  return handle(new Request(url, request), { ip: request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || 'unknown' })
}
export { run as GET, run as POST, run as PATCH, run as DELETE }
