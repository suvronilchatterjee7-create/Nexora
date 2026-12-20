// Tests the server with a database that lives only in memory, and the shared test ETH on a private practice chain.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createTestClient, http, publicActions } from 'viem'
import { foundry } from 'viem/chains'
import { createApi, hashPassword, checkPassword } from '../server/api.js'
import { openDatabase } from '../server/db.js'
import anvil from '../tools/anvil-path.mjs'

const url = 'http://127.0.0.1:8598', chain = createTestClient({ chain: foundry, mode: 'anvil', transport: http(url), pollingInterval: 30 }).extend(publicActions)
let db, api, node
const call = async (method, path, body, { cookie, origin = 'http://nexora.test', ip = '1.1.1.1', raw } = {}) => {
  const headers = { host: 'nexora.test', ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}) }
  const r = await api(new Request(`http://nexora.test/api/${path}`, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), { ip })
  return { status: r.status, body: await r.json(), set: r.headers.get('set-cookie'), cookie: r.headers.get('set-cookie')?.split(';')[0] }
}
const person = (n) => ({ email: `${n}@example.com`, password: `correct horse ${n}`, name: n, agentName: 'Zoya', role: 'buyer' })
const deal = (id, more) => ({ id, at: Date.now(), agent: 'Zoya', role: 'buyer', goods: 'Price lists', other: 'Vihaan', asked: 20, price: 17, result: 'Paid', bonus: 0, rows: 240, unique: 240, ...more })

before(async () => {
  node = spawn(anvil, ['--port', '8598', '--silent'], { stdio: 'ignore' })
  for (let i = 0; i < 100; i++) { try { await chain.getChainId(); break } catch { await new Promise((r) => setTimeout(r, 100)) } }
  db = await openDatabase({ url: process.env.TEST_DATABASE_URL || '', folder: 'memory://' })
  api = createApi(() => db, { funderOptions: { chain: foundry, transport: http(url) } })
})
after(async () => { node?.kill(); await db?.close() })

test('passwords are salted, and only the right one matches', async () => {
  const a = await hashPassword('same password'), b = await hashPassword('same password')
  assert.notEqual(a, b); assert.ok(!a.includes('same'))
  assert.equal(await checkPassword('same password', a), true); assert.equal(await checkPassword('Same password', a), false)
})
test('a person can sign up, log out and come back', async () => {
  const up = await call('POST', 'signup', person('asha'))
  assert.equal(up.status, 201); assert.match(up.set, /HttpOnly; SameSite=Lax/); assert.ok(!JSON.stringify(up.body).includes('password'))
  assert.equal((await call('GET', 'me', undefined, up)).body.user.email, 'asha@example.com')
  await call('POST', 'logout', {}, up)
  assert.equal((await call('GET', 'me', undefined, up)).body.user, null)
  const back = await call('POST', 'login', { email: ' ASHA@example.com ', password: person('asha').password })
  assert.equal(back.body.user.agentName, 'Zoya')
})
test('the same email cannot be taken twice', async () => {
  assert.equal((await call('POST', 'signup', { ...person('asha'), password: 'another password' })).status, 409)
})
test('a wrong email and a wrong password look the same', async () => {
  const a = await call('POST', 'login', { email: 'nobody@example.com', password: 'whatever it is' }), b = await call('POST', 'login', { email: 'asha@example.com', password: 'whatever it is' })
  assert.deepEqual([a.status, a.body], [401, b.body])
})
test('guessing a password is stopped', async () => {
  await call('POST', 'signup', person('guess'))
  for (let i = 0; i < 8; i++) assert.equal((await call('POST', 'login', { email: 'guess@example.com', password: `try number ${i}` })).status, 401)
  assert.equal((await call('POST', 'login', { email: 'guess@example.com', password: person('guess').password })).status, 429)
})
test('requests from other websites are refused', async () => {
  for (const origin of ['http://evil.example', 'null', null]) assert.equal((await call('POST', 'signup', person('evil'), { origin })).status, 403)
})
test('bad details are refused', async () => {
  for (const bad of [{ email: 'nope' }, { password: 'short' }, { name: '' }, { agentName: 'A name that is far too long' }, { role: 'admin' }, { name: 'a\u0000b' }]) assert.equal((await call('POST', 'signup', { ...person('bad'), ...bad })).status, 400, JSON.stringify(bad))
  assert.equal((await call('POST', 'signup', undefined, { raw: '{oops' })).status, 400)
  assert.equal((await call('POST', 'login', { email: { $ne: 1 }, password: 'x' })).status, 400)
  assert.equal((await call('GET', 'secrets')).status, 404)
})
test('deals belong to one person, and are saved once', async () => {
  const a = await call('POST', 'signup', person('one')), b = await call('POST', 'signup', person('two'))
  assert.equal((await call('POST', 'deals', { deals: [deal('1')] })).status, 401)
  await call('POST', 'deals', { deals: [deal('1'), deal('2', { role: 'seller', price: 25 })] }, a)
  await call('POST', 'deals', { deals: [deal('1', { price: 3 })] }, a)
  assert.deepEqual((await call('GET', 'deals', undefined, a)).body.deals.map((d) => d.delta).sort(), [-17, 25])
  assert.equal((await call('GET', 'deals', undefined, b)).body.deals.length, 0)
})
test('a browser cannot invent its own gain, or slip in extra data', async () => {
  const a = await call('POST', 'signup', person('liar'))
  await call('POST', 'deals', { deals: [deal('x', { delta: 999999, admin: true, proof: { lock: 'javascript:alert(1)', explorer: 'http://evil.example' } })] }, a)
  const [d] = (await call('GET', 'deals', undefined, a)).body.deals
  assert.equal(d.delta, -17); assert.ok(!('admin' in d) && !('proof' in d))
  for (const bad of [{ price: -5 }, { price: 1.5 }, { at: 'now' }, { role: 'owner' }, { goods: 'x'.repeat(99) }]) assert.equal((await call('POST', 'deals', { deals: [deal('y', bad)] }, a)).status, 400)
})
test('database commands typed as text stay text', async () => {
  const name = `x'); drop table users;--`, a = await call('POST', 'signup', { ...person('sql'), name })
  assert.equal(a.body.user.name, name); assert.equal((await call('GET', 'me', undefined, a)).body.user.name, name)
})
test('changes are saved, and deleting an account needs the password', async () => {
  const a = await call('POST', 'signup', person('gone'))
  assert.equal((await call('PATCH', 'me', { agentName: 'Tara', role: 'seller' }, a)).body.user.agentName, 'Tara')
  await call('POST', 'deals', { deals: [deal('1')] }, a)
  assert.equal((await call('DELETE', 'me', { password: 'wrong password' }, a)).status, 403)
  assert.equal((await call('DELETE', 'me', { password: person('gone').password }, a)).status, 200)
  assert.equal((await call('GET', 'me', undefined, a)).body.user, null)
  assert.equal((await call('POST', 'login', person('gone'))).status, 401)
})
test('shared test ETH reaches the user, twice a day at most, even with double clicks', async () => {
  const a = await call('POST', 'signup', person('gas')), to = '0x00000000000000000000000000000000000a1ce5'
  assert.equal((await call('GET', 'gas')).status, 401)
  const s = (await call('GET', 'gas', undefined, a)).body
  assert.equal(s.reason, 'empty'); assert.ok(!JSON.stringify(s).includes('private'))
  assert.equal((await call('POST', 'gas', { address: to }, a)).status, 409)
  await chain.setBalance({ address: s.address, value: 10n ** 18n })
  assert.equal((await call('POST', 'gas', { address: 'not an address' }, a)).status, 400)
  const tries = await Promise.all(Array.from({ length: 5 }, () => call('POST', 'gas', { address: to }, a)))
  assert.deepEqual(tries.map((t) => t.status).sort(), [200, 200, 409, 409, 409])
  for (const t of tries.filter((x) => x.status === 200)) await chain.waitForTransactionReceipt({ hash: t.body.hash })
  assert.ok(await chain.getBalance({ address: to }) > 0n)
})
test('without a database the website is told, and nothing breaks', async () => {
  const none = createApi(() => null), ask = (m, p) => none(new Request(`http://nexora.test/api/${p}`, { method: m }))
  assert.deepEqual(await (await ask('GET', 'me')).json(), { database: false, user: null }); assert.equal((await ask('POST', 'login')).status, 503)
})
