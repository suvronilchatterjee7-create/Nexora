// The Nexora server: accounts, saved deals, and a shared pot of test ETH. It takes a web Request and returns a Response,
// so the same code runs on a laptop (through Vite) and online (as a Vercel function).
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { createFunder } from './funder.js'

const derive = promisify(scrypt), COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const COOKIE = 'nexora_session', DAYS = 30, MAX_BODY = 200_000, MAX_DEALS = 2000
const sha = (s) => createHash('sha256').update(s).digest('hex')

export async function hashPassword(password) {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('base64')}$${(await derive(password.normalize('NFKC'), salt, 32, COST)).toString('base64')}`
}
export async function checkPassword(password, stored) {
  const [, salt, hash] = stored.split('$'), want = Buffer.from(hash, 'base64')
  return timingSafeEqual(want, await derive(password.normalize('NFKC'), Buffer.from(salt, 'base64'), want.length, COST))
}
// Checked when an email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY = `scrypt$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(32).toString('base64')}`

class Problem extends Error { constructor(status, message) { super(message); this.status = status } }
const text = (v, max, label) => {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max || /[\u0000-\u001f\u007f]/.test(v)) throw new Problem(400, `Please check ${label}.`)
  return v.trim()
}
const readEmail = (v) => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (e.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Problem(400, 'Enter a full email address, like name@example.com.')
  return e
}
const readRole = (v) => { if (!['buyer', 'seller'].includes(v)) throw new Problem(400, 'Choose whether your agent buys or sells.'); return v }
const whole = (v, lo, hi) => { if (!Number.isInteger(v) || v < lo || v > hi) throw new Problem(400, 'That deal could not be saved.'); return v }

// Keeps only the known parts of a deal, so nothing unexpected is ever stored or sent back.
function readDeal(d) {
  if (!d || typeof d !== 'object') throw new Problem(400, 'That deal could not be saved.')
  const price = whole(d.price, 1, 10_000), result = d.result === 'Refunded' ? 'Refunded' : 'Paid', role = readRole(d.role), bonus = whole(d.bonus ?? 0, 0, 1000)
  const e = {
    at: whole(d.at, 1_700_000_000_000, Date.now() + 86_400_000), agent: text(d.agent, 24, 'the agent’s name'), role, goods: text(d.goods, 40, 'the goods'), other: text(d.other, 24, 'the other agent'),
    asked: whole(d.asked, 1, 10_000), price, result, bonus, rows: whole(d.rows ?? 0, 0, 1e6), unique: whole(d.unique ?? 0, 0, 1e6),
    delta: result === 'Refunded' ? bonus : role === 'buyer' ? -price : price, // worked out here, never taken from the browser
  }
  if (d.proof && typeof d.proof === 'object') {
    const p = d.proof, hash = (v) => /^0x[0-9a-f]{64}$/i.test(v), address = (v) => /^0x[0-9a-f]{40}$/i.test(v)
    if (hash(p.lock) && hash(p.settle) && address(p.contract) && address(p.buyer) && address(p.seller)) e.proof = { network: text(p.network, 40, 'the network'), explorer: p.explorer === 'https://sepolia.basescan.org' ? p.explorer : null, contract: p.contract, buyer: p.buyer, seller: p.seller, lock: p.lock, settle: p.settle }
  }
  return [text(d.id, 80, 'the deal'), e]
}

export function createApi(openDb, { funderOptions } = {}) {
  let opening
  const database = () => (opening ??= Promise.resolve(openDb()).catch((e) => { opening = null; throw e }))
  let funder

  const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } })
  const cookie = (value, secure, age) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`
  const publicUser = (u) => ({ email: u.email, name: u.name, agentName: u.agent_name, role: u.role })

  async function slowDown(db, keys, limit, minutes, message) {
    for (const key of keys) {
      const [{ n }] = await db.query(`select count(*)::int as n from attempts where key = $1 and at > now() - ($2::int * interval '1 minute')`, [key, minutes])
      if (n >= limit) throw new Problem(429, message)
    }
  }
  const count = async (db, keys) => { for (const k of keys) await db.query('insert into attempts(key) values ($1)', [k]) }
  async function startSession(db, user, secure) {
    const token = randomBytes(32).toString('base64url')
    await db.query(`insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + ($3::int * interval '1 day'))`, [sha(token), user.id, DAYS])
    await db.query('delete from sessions where expires_at < now()')
    await db.query(`delete from attempts where at < now() - interval '1 day'`)
    return cookie(token, secure, DAYS * 86400)
  }

  return async function handle(request, { ip = 'unknown' } = {}) {
    try {
      const url = new URL(request.url), path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, ''), method = request.method, route = `${method} ${path}`
      const db = await database()
      if (!db) return json({ database: false, user: null }, path === 'me' && method === 'GET' ? 200 : 503)
      const secure = (request.headers.get('x-forwarded-proto') || url.protocol).startsWith('https')

      // Only this website's own pages may change anything.
      if (method !== 'GET') {
        const origin = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host
        let same = false; try { same = new URL(origin).host === host } catch { /* no usable origin */ }
        if (!same) throw new Problem(403, 'This request did not come from the Nexora website.')
      }
      const body = async () => {
        const raw = await request.text()
        if (raw.length > MAX_BODY) throw new Problem(413, 'That is too much data at once.')
        try { const b = JSON.parse(raw); if (b && typeof b === 'object' && !Array.isArray(b)) return b } catch { /* handled below */ }
        throw new Problem(400, 'The request could not be read.')
      }
      const token = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
      const [user] = token ? await db.query('select u.* from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()', [sha(token)]) : []
      const signedIn = () => { if (!user) throw new Problem(401, 'Please log in again.'); return user }

      if (route === 'GET me') return json({ database: true, user: user ? publicUser(user) : null })

      if (route === 'POST signup') {
        const b = await body(), email = readEmail(b.email), name = text(b.name, 30, 'your name'), agent = text(b.agentName, 12, 'your agent’s name'), role = readRole(b.role)
        if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 200) throw new Problem(400, 'Use a password with at least 8 characters.')
        const keys = [`signup:${ip}`]
        await slowDown(db, keys, 20, 60, 'Too many new accounts from this network. Please try again in an hour.')
        await count(db, keys)
        const [made] = await db.query('insert into users(email, name, agent_name, role, password_hash) values ($1, $2, $3, $4, $5) on conflict (email) do nothing returning *', [email, name, agent, role, await hashPassword(b.password)])
        if (!made) throw new Problem(409, 'This email already has an account. Log in instead.')
        return json({ user: publicUser(made) }, 201, { 'set-cookie': await startSession(db, made, secure) })
      }

      if (route === 'POST login') {
        const b = await body(), email = readEmail(b.email), password = typeof b.password === 'string' ? b.password.slice(0, 200) : ''
        const mine = [`login:${email}`], network = [`login-ip:${ip}`]
        await slowDown(db, mine, 8, 15, 'Too many tries. Please wait 15 minutes.')
        await slowDown(db, network, 60, 15, 'Too many tries. Please wait 15 minutes.')
        const [found] = await db.query('select * from users where email = $1', [email])
        const right = await checkPassword(password, found?.password_hash ?? DUMMY)
        if (!found || !right) { await count(db, [...mine, ...network]); throw new Problem(401, 'The email or password is not right.') }
        await db.query('delete from attempts where key = $1', mine)
        return json({ user: publicUser(found) }, 200, { 'set-cookie': await startSession(db, found, secure) })
      }

      if (route === 'POST logout') {
        if (token) await db.query('delete from sessions where token_hash = $1', [sha(token)])
        return json({ ok: true }, 200, { 'set-cookie': cookie('', secure, 0) })
      }

      if (route === 'PATCH me') {
        const u = signedIn(), b = await body()
        const [next] = await db.query('update users set name = $2, agent_name = $3, role = $4 where id = $1 returning *', [u.id, b.name === undefined ? u.name : text(b.name, 30, 'your name'), b.agentName === undefined ? u.agent_name : text(b.agentName, 12, 'your agent’s name'), b.role === undefined ? u.role : readRole(b.role)])
        return json({ user: publicUser(next) })
      }

      if (route === 'DELETE me') {
        const u = signedIn(), b = await body()
        await slowDown(db, [`delete:${u.id}`], 8, 15, 'Too many tries. Please wait 15 minutes.')
        if (!(await checkPassword(typeof b.password === 'string' ? b.password.slice(0, 200) : '', u.password_hash))) { await count(db, [`delete:${u.id}`]); throw new Problem(403, 'The password is not right.') }
        await db.query('delete from users where id = $1', [u.id])
        return json({ ok: true }, 200, { 'set-cookie': cookie('', secure, 0) })
      }

      if (route === 'GET deals') {
        const rows = await db.query('select entry from (select entry, at from deals where user_id = $1 order by at desc limit $2) d order by at', [signedIn().id, MAX_DEALS])
        return json({ deals: rows.map((r) => (typeof r.entry === 'string' ? JSON.parse(r.entry) : r.entry)) })
      }

      if (route === 'POST deals') {
        const u = signedIn(), { deals } = await body()
        if (!Array.isArray(deals) || !deals.length || deals.length > 100) throw new Problem(400, 'Send between 1 and 100 deals at a time.')
        const ready = deals.map(readDeal)
        const [{ n }] = await db.query('select count(*)::int as n from deals where user_id = $1', [u.id])
        if (n + ready.length > 20_000) throw new Problem(409, 'This account has reached its limit of saved deals.')
        for (const [id, e] of ready) await db.query('insert into deals(user_id, client_id, at, entry) values ($1, $2, to_timestamp($3::float8 / 1000), $4::text::jsonb) on conflict do nothing', [u.id, id, e.at, JSON.stringify(e)])
        return json({ saved: ready.length })
      }

      if (path === 'gas') {
        const u = signedIn()
        funder ??= createFunder(db, funderOptions)
        if (method === 'GET') return json(await funder.status(u))
        if (method === 'POST') { const r = await funder.give(u, (await body()).address); return json(r, r.error ? r.status : 200) }
      }
      throw new Problem(404, 'There is nothing here.')
    } catch (e) {
      if (e instanceof Problem) return json({ error: e.message }, e.status)
      console.error('[nexora api]', e)
      return json({ error: 'The server had a problem. Please try again.' }, 500)
    }
  }
}
