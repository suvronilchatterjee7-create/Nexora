// The website's side of the Nexora server. Finished deals wait in an outbox until the server has saved them,
// so a short network drop never loses a record.
import { entriesFor, forgetLocalDeals } from './accounts.js'

const ask = async (method, path, body) => {
  let r
  try { r = await fetch(`/api/${path}`, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) }) } catch { return { error: 'The server did not answer. Please check your connection and try again.', offline: true } }
  const data = await r.json().catch(() => ({ error: 'The server did not answer properly.' }))
  return r.ok ? data : { error: data.error || 'The server did not answer properly.', status: r.status, database: data.database }
}

export const me = () => ask('GET', 'me')
export const signUp = (p) => ask('POST', 'signup', p)
export const logInOnline = (p) => ask('POST', 'login', p)
export const logOutOnline = () => ask('POST', 'logout', {})
export const deleteAccount = (password) => ask('DELETE', 'me', { password })
export const gas = { status: () => ask('GET', 'gas'), claim: (address) => ask('POST', 'gas', { address }) }

let timer, waiting = {}
export const changeProfile = (p) => { waiting = { ...waiting, ...p }; clearTimeout(timer); timer = setTimeout(() => { const now = waiting; waiting = {}; ask('PATCH', 'me', now) }, 700) }

const KEY = (email) => `nexora-outbox:${email}`
const box = (email) => { try { const b = JSON.parse(localStorage.getItem(KEY(email))); return Array.isArray(b) ? b : [] } catch { return [] } }
const keep = (email, list) => { try { if (list.length) localStorage.setItem(KEY(email), JSON.stringify(list)); else localStorage.removeItem(KEY(email)) } catch (e) { console.error(e) } }

const sending = new Set()
async function flush(email) {
  if (sending.has(email)) return
  sending.add(email)
  try {
    for (let list = box(email); list.length; list = box(email)) {
      const some = list.slice(0, 100), r = await ask('POST', 'deals', { deals: some })
      // A deal the server will never accept is dropped, so it can't block the ones behind it.
      if (r.error && r.status !== 400) break
      const ids = new Set((r.error && some.length > 1 ? [] : some).map((d) => d.id))
      if (!ids.size) { for (const d of some) await ask('POST', 'deals', { deals: [d] }); some.forEach((d) => ids.add(d.id)) }
      keep(email, box(email).filter((d) => !ids.has(d.id)))
    }
  } finally { sending.delete(email) }
}
export function sendDeal(email, entry) { keep(email, [...box(email), { ...entry, id: crypto.randomUUID() }]); flush(email) }

// Everything saved for this person. Deals from before the server existed are moved over once.
export async function loadDeals(email) {
  const old = entriesFor(email)
  if (old.length) { keep(email, [...box(email), ...old.map((e) => ({ ...e, id: `browser-${e.at}-${e.other}-${e.price}-${e.result}` }))]); forgetLocalDeals(email) }
  await flush(email)
  const r = await ask('GET', 'deals')
  return [...(r.deals ?? []), ...box(email)].sort((a, b) => a.at - b.at)
}
if (typeof window !== 'undefined') window.addEventListener('online', () => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith('nexora-outbox:')) flush(k.slice(14)) } })
