// Runs the vault contract on a private practice chain (Anvil) that only lives as long as this test.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createTestClient, http, publicActions, walletActions, keccak256, toHex, getContract } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { foundry } from 'viem/chains'

const { abi, bytecode } = JSON.parse(readFileSync(new URL('../contracts/NexoraMarket.json', import.meta.url), 'utf8'))
const PORT = 8599, url = `http://127.0.0.1:${PORT}`
const chain = createTestClient({ chain: foundry, mode: 'anvil', transport: http(url), pollingInterval: 30 }).extend(publicActions).extend(walletActions)
const [owner, inspector, buyer, seller, other] = Array.from({ length: 5 }, () => privateKeyToAccount(generatePrivateKey()))
const goods = keccak256(toHex('rows'))
let node, market, address

const send = async (account, functionName, args = [], value) => {
  const { request } = await chain.simulateContract({ address, abi, functionName, args, account, value })
  return chain.waitForTransactionReceipt({ hash: await chain.writeContract(request) })
}
const fails = (p, name) => assert.rejects(p, (e) => { assert.ok(e.message.includes(name), `expected ${name}, got ${e.message.slice(0, 200)}`); return true })
const credits = (a) => market.read.balanceOf([a.address])
// Credits must never appear or vanish, whatever happened before.
const balanced = async () => {
  let sum = await market.read.balanceOf([address])
  for (const a of [owner, inspector, buyer, seller, other]) sum += await credits(a)
  assert.equal(sum, await market.read.totalSupply())
}

before(async () => {
  const { default: bin } = await import('../tools/anvil-path.mjs')
  node = spawn(bin, ['--port', String(PORT), '--silent'], { stdio: 'ignore' })
  for (let i = 0; i < 100; i++) { try { await chain.getChainId(); break } catch { await new Promise((r) => setTimeout(r, 100)) } }
  for (const a of [owner, inspector, buyer, seller, other]) await chain.setBalance({ address: a.address, value: 10n ** 18n })
  const r = await chain.waitForTransactionReceipt({ hash: await chain.deployContract({ abi, bytecode, args: [inspector.address], account: owner }) })
  address = r.contractAddress; market = getContract({ address, abi, client: chain })
  await send(owner, 'enroll', [[buyer.address, seller.address, other.address], [100n, 30n, 60n]])
})
after(() => node?.kill())

test('only the owner can hand out credits', async () => {
  await fails(send(buyer, 'enroll', [[buyer.address], [5n]]), 'NotAllowed')
})
test('enroll shares test ETH for gas', async () => {
  const was = await chain.getBalance({ address: other.address })
  await send(owner, 'enroll', [[other.address, buyer.address], [0n, 0n]], 2000n)
  assert.equal(await chain.getBalance({ address: other.address }), was + 1000n)
})
test('nobody can buy from a seller without a deposit', async () => {
  await fails(send(buyer, 'lock', [seller.address, 25n, 500, goods]), 'NoStall')
})
test('an honest deal pays the seller, once, and only by the inspector', async () => {
  await send(seller, 'openStall')
  await send(buyer, 'lock', [seller.address, 25n, 500, goods])
  assert.equal(await market.read.held(), 25n); assert.equal(await credits(buyer), 75n)
  await fails(send(seller, 'closeStall'), 'NotAllowed')
  await fails(send(buyer, 'settle', [0n, 500n]), 'NotAllowed')
  await fails(send(seller, 'settle', [0n, 500n]), 'NotAllowed')
  await send(inspector, 'settle', [0n, 500n])
  assert.equal(await credits(seller), 25n); assert.equal(await market.read.held(), 0n)
  await fails(send(inspector, 'settle', [0n, 0n]), 'BadDeal')
  await balanced()
})
test('a buyer cannot spend more than it has, or buy from itself', async () => {
  await fails(send(buyer, 'lock', [seller.address, 76n, 500, goods]), 'NotEnoughCredits')
  await fails(send(seller, 'lock', [seller.address, 1n, 500, goods]), 'BadDeal')
})
test('the buyer can reclaim the money only if the inspector stays silent', async () => {
  await send(buyer, 'lock', [seller.address, 20n, 500, goods])
  await fails(send(buyer, 'reclaim', [1n]), 'NotAllowed')
  await chain.increaseTime({ seconds: 601 }); await chain.mine({ blocks: 1 })
  await fails(send(other, 'reclaim', [1n]), 'NotAllowed')
  await send(buyer, 'reclaim', [1n]); assert.equal(await credits(buyer), 75n)
  await fails(send(inspector, 'settle', [1n, 500n]), 'BadDeal')
  await balanced()
})
test('an honest seller can leave with the deposit', async () => {
  await send(seller, 'closeStall'); assert.equal(await credits(seller), 55n)
  await balanced()
})
test('a cheat loses the deposit and is banned, even with two deals open', async () => {
  await send(other, 'openStall')
  await send(buyer, 'lock', [other.address, 18n, 500, goods]); await send(buyer, 'lock', [other.address, 10n, 500, goods])
  await send(inspector, 'settle', [2n, 210n])
  assert.equal(await credits(buyer), 80n); assert.equal(await credits(inspector), 15n)
  await send(inspector, 'settle', [3n, 210n]); assert.equal(await credits(buyer), 90n)
  assert.equal(await market.read.depositOf([other.address]), 0n)
  await fails(send(other, 'openStall'), 'NotAllowed')
  await balanced()
})
