// Runs the vault contract on a private practice chain (Anvil) that only lives as long as this test.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createTestClient, http, publicActions, walletActions, keccak256, toHex, getContract } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { foundry } from 'viem/chains'
import anvil from '../tools/anvil-path.mjs'

const { abi, bytecode } = JSON.parse(readFileSync(new URL('../contracts/NexoraMarket.json', import.meta.url), 'utf8'))
const PORT = 8599, url = `http://127.0.0.1:${PORT}`, CREDIT = 10n ** 11n
const chain = createTestClient({ chain: foundry, mode: 'anvil', transport: http(url), pollingInterval: 30 }).extend(publicActions).extend(walletActions)
const [owner, inspector, buyer, seller, other] = Array.from({ length: 5 }, () => privateKeyToAccount(generatePrivateKey()))
const goods = keccak256(toHex('rows'))
let node, market, address

const send = async (account, functionName, args = [], credits = 0n) => {
  const { request } = await chain.simulateContract({ address, abi, functionName, args, account, value: credits * CREDIT })
  return chain.waitForTransactionReceipt({ hash: await chain.writeContract(request) })
}
const fails = (p, name) => assert.rejects(p, (e) => { assert.ok(e.message.includes(name), `expected ${name}, got ${e.message.slice(0, 200)}`); return true })
const eth = (a) => chain.getBalance({ address: a.address ?? a })
// How a wallet's balance changed, in credits, not counting its own network fees.
const change = async (account, job) => {
  const was = await eth(account), r = await job(), fee = r.from.toLowerCase() === account.address.toLowerCase() ? r.gasUsed * r.effectiveGasPrice : 0n
  return (await eth(account) - was + fee) / CREDIT
}
// The contract must hold exactly the locked payments, the deposits and anything still owed.
const balanced = async () => {
  let sum = await market.read.held()
  for (const a of [buyer, seller, other]) sum += await market.read.depositOf([a.address])
  assert.equal(await eth(address), sum * CREDIT)
}
const lock = (price, to = seller) => send(buyer, 'lock', [to.address, price, 500, goods], price)

before(async () => {
  node = spawn(anvil, ['--port', String(PORT), '--silent'], { stdio: 'ignore' })
  for (let i = 0; i < 100; i++) { try { await chain.getChainId(); break } catch { await new Promise((r) => setTimeout(r, 100)) } }
  for (const a of [owner, inspector, buyer, seller, other]) await chain.setBalance({ address: a.address, value: 10n ** 18n })
  const r = await chain.waitForTransactionReceipt({ hash: await chain.deployContract({ abi, bytecode, args: [inspector.address], account: owner }) })
  address = r.contractAddress; market = getContract({ address, abi, client: chain })
})
after(() => node?.kill())

test('fund shares test ETH exactly and keeps none of it', async () => {
  assert.equal(await change(buyer, () => send(owner, 'fund', [[buyer.address, other.address], [5n * CREDIT, 3n * CREDIT]], 8n)), 5n)
  await fails(send(owner, 'fund', [[buyer.address], [5n * CREDIT]], 6n), 'WrongAmount')
  await fails(send(owner, 'fund', [[buyer.address], [5n * CREDIT]], 4n), 'WrongAmount')
  await balanced()
})
test('nobody can buy from a seller without a deposit', () => fails(lock(25n), 'NoStall'))
test('the deposit and the price must be paid exactly', async () => {
  await fails(send(seller, 'openStall', [], 29n), 'WrongAmount')
  await send(seller, 'openStall', [], 30n)
  await fails(send(buyer, 'lock', [seller.address, 25n, 500, goods], 24n), 'WrongAmount')
  await fails(send(buyer, 'lock', [seller.address, 25n, 500, goods], 26n), 'WrongAmount')
})
test('an honest deal pays the seller, once, and only by the inspector', async () => {
  assert.equal(await change(buyer, () => lock(25n)), -25n)
  assert.equal(await market.read.held(), 25n); await balanced()
  await fails(send(seller, 'closeStall'), 'NotAllowed')
  await fails(send(buyer, 'settle', [0n, 500n]), 'NotAllowed')
  await fails(send(seller, 'settle', [0n, 500n]), 'NotAllowed')
  await fails(send(owner, 'settle', [0n, 500n]), 'NotAllowed')
  assert.equal(await change(seller, () => send(inspector, 'settle', [0n, 500n])), 25n)
  await fails(send(inspector, 'settle', [0n, 0n]), 'BadDeal')
  await balanced()
})
test('nobody can buy from itself', () => fails(send(seller, 'lock', [seller.address, 1n, 500, goods], 1n), 'BadDeal'))
test('the buyer can reclaim the money only if the inspector stays silent', async () => {
  await lock(20n)
  await fails(send(buyer, 'reclaim', [1n]), 'NotAllowed')
  await chain.increaseTime({ seconds: 601 }); await chain.mine({ blocks: 1 })
  await fails(send(other, 'reclaim', [1n]), 'NotAllowed')
  assert.equal(await change(buyer, () => send(buyer, 'reclaim', [1n])), 20n)
  await fails(send(inspector, 'settle', [1n, 500n]), 'BadDeal')
  await balanced()
})
test('an honest seller can leave with the deposit', async () => {
  assert.equal(await change(seller, () => send(seller, 'closeStall')), 30n)
  await balanced()
})
test('a cheat loses the deposit and is banned, even with two deals open', async () => {
  await send(other, 'openStall', [], 30n)
  await lock(18n, other); await lock(10n, other)
  const was = await eth(inspector)
  assert.equal(await change(buyer, () => send(inspector, 'settle', [2n, 210n])), 33n)
  assert.ok(await eth(inspector) < was + 15n * CREDIT) // 15 credits, less its own fee
  assert.equal(await change(buyer, () => send(inspector, 'settle', [3n, 210n])), 10n)
  assert.equal(await market.read.depositOf([other.address]), 0n)
  await fails(send(other, 'openStall', [], 30n), 'NotAllowed')
  await balanced(); assert.equal(await eth(address), 0n)
})
test('a wallet that refuses money cannot block a deal', async () => {
  const stubborn = '0x00000000000000000000000000000000000beef1'
  await chain.setCode({ address: stubborn, bytecode: '0x60006000fd' }) // always refuses
  await chain.setBalance({ address: stubborn, value: 10n ** 18n }); await chain.impersonateAccount({ address: stubborn })
  await send(stubborn, 'openStall', [], 30n)
  await send(buyer, 'lock', [stubborn, 12n, 500, goods], 12n)
  await send(inspector, 'settle', [4n, 500n])
  assert.equal(await market.read.owed([stubborn]), 12n * CREDIT)
  await fails(send(buyer, 'collect'), 'NotAllowed')
})
