// Gives every agent its own wallet, and mirrors each deal in the NexoraMarket contract.
// Test networks only. The keys are made in this browser, stay in this browser, and must never hold real money.
import { createPublicClient, createWalletClient, fallback, http, keccak256, concat, toHex, toBytes, formatEther, parseEventLogs } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { baseSepolia, foundry } from 'viem/chains'
import contract from '../contracts/NexoraMarket.json'

const { abi, bytecode } = contract
const SEED = 'nexora-test-seed'
export const NETWORKS = {
  base: { name: 'Base Sepolia', chain: baseSepolia, poll: 1500, transport: () => fallback([http('https://sepolia.base.org', { batch: true }), http('https://base-sepolia-rpc.publicnode.com', { batch: true })]), explorer: 'https://sepolia.basescan.org' },
  local: { name: 'Practice chain', chain: foundry, poll: 150, transport: () => http('http://127.0.0.1:8545', { batch: true }), explorer: null },
}
const BOTS = ['aarav', 'kiara', 'vihaan', 'kabir', 'anaya', 'myra'], NAMES = { aarav: 'Aarav', kiara: 'Kiara', vihaan: 'Vihaan', kabir: 'Kabir', anaya: 'Anaya', myra: 'Myra' }
const SELLERS = new Set(['aarav', 'kiara', 'vihaan'])
const DEPOSIT = 30n, TX_GAS = 220000n, TX_EACH = 6n

const seed = () => {
  let s = localStorage.getItem(SEED)
  if (!/^0x[0-9a-f]{64}$/.test(s || '')) { s = generatePrivateKey(); localStorage.setItem(SEED, s) }
  return s
}
const accountFor = (label) => privateKeyToAccount(keccak256(concat([seed(), toHex(label)])))
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const why = (e) => (e?.shortMessage || e?.message || String(e)).split('\n')[0].slice(0, 160)

export function createChain(mode, userKey) {
  const net = NETWORKS[mode], store = `nexora-contract-${net.chain.id}`
  const read = createPublicClient({ chain: net.chain, transport: net.transport(), pollingInterval: net.poll })
  const treasury = accountFor('treasury')
  const queues = new Map(), joined = new Map(), open = new Map()
  const self = {
    mode, network: net.name, explorer: net.explorer, treasury: treasury.address, treasuryEth: null, need: null,
    status: 'checking', message: '', contract: null, held: null, wallets: [], payments: [], closed: false,
    get ready() { return self.status === 'ready' },
    link: (kind, value) => (net.explorer ? `${net.explorer}/${kind}/${value}` : null),
  }
  const labelOf = (a, run) => (a.id === 'you' ? `you:${userKey}` : a.honest === false ? `cheat:${run}:${a.id}` : a.id)
  const wallet = (label, name, role) => {
    let w = self.wallets.find((x) => x.label === label)
    if (!w) { w = { label, name, role, account: accountFor(label), eth: null, credits: null }; w.address = w.account.address; self.wallets.push(w) }
    w.name = name; w.role = role
    return w
  }
  for (const id of BOTS) wallet(id, NAMES[id], id === 'myra' ? 'Inspector' : SELLERS.has(id) ? 'Seller' : 'Buyer')

  // One transaction at a time per wallet, so their order numbers never clash.
  const inLine = (account, job) => {
    const next = (queues.get(account.address) ?? Promise.resolve()).catch(() => {}).then(job)
    queues.set(account.address, next)
    return next
  }
  const send = (account, make) => inLine(account, async () => {
    let hash
    for (let tries = 0; !hash; tries++) {
      try { hash = await make(createWalletClient({ account, chain: net.chain, transport: net.transport() })) } catch (e) { if (tries >= 3) throw e; await pause(net.poll) } // the node may be a block behind
    }
    const receipt = await read.waitForTransactionReceipt({ hash, timeout: 90000 })
    if (receipt.status !== 'success') throw new Error('The transaction was refused by the contract.')
    return receipt
  })
  const call = (account, functionName, args = [], value) => send(account, (w) => w.writeContract({ address: self.contract, abi, functionName, args, value }))
  const look = (functionName, args = []) => read.readContract({ address: self.contract, abi, functionName, args })

  const gasEach = async () => { const price = await read.getGasPrice(); return { price, each: price * TX_GAS * TX_EACH } }
  async function refresh() {
    try {
      const [{ price, each }, eth] = await Promise.all([gasEach(), read.getBalance({ address: treasury.address })])
      self.treasuryEth = eth
      self.need = price * 4000000n + each * BigInt(BOTS.length + 5) // setup, every wallet, and room for a few cheats
      self.low = !!self.contract && mode === 'base' && eth < each * 2n
      await Promise.all(self.wallets.map(async (w) => {
        const [e, c] = await Promise.all([read.getBalance({ address: w.address }), self.contract ? look('balanceOf', [w.address]) : null])
        w.eth = e; w.credits = c
      }))
      if (self.contract) self.held = Number(await look('held'))
    } catch (e) { if (self.status !== 'starting') { self.status = 'offline'; self.message = mode === 'local' ? 'The practice chain is not running on this laptop.' : `Base Sepolia did not answer. ${why(e)}` } return false }
    return true
  }

  // Uses the contract this browser set up earlier, if it is still there and still ours.
  async function findContract() {
    const address = localStorage.getItem(store)
    if (!/^0x[0-9a-fA-F]{40}$/.test(address || '')) return
    const code = await read.getCode({ address })
    if (!code) return
    const [owner, inspector] = await Promise.all(['owner', 'inspector'].map((functionName) => read.readContract({ address, abi, functionName })))
    if (owner === treasury.address && inspector === accountFor('myra').address) self.contract = address
  }
  self.check = async () => {
    self.status = 'checking'; self.message = ''
    try {
      if ((await read.getChainId()) !== net.chain.id) throw new Error('This is a different network than expected.')
      if (!self.contract) await findContract()
    } catch (e) { self.status = 'offline'; self.message = mode === 'local' ? 'The practice chain is not running on this laptop.' : `Base Sepolia did not answer. ${why(e)}`; return }
    if (!(await refresh())) return
    self.status = self.contract ? 'ready' : mode === 'base' && self.treasuryEth < self.need ? 'needs-gas' : 'can-start'
  }

  self.start = async () => {
    if (['starting', 'ready'].includes(self.status)) return
    self.status = 'starting'
    try {
      if (mode === 'local') await read.request({ method: 'anvil_setBalance', params: [treasury.address, toHex(10n ** 18n)] })
      self.message = 'Putting the vault contract on the network'
      const receipt = await send(treasury, (w) => w.deployContract({ abi, bytecode, args: [accountFor('myra').address] }))
      self.contract = receipt.contractAddress
      localStorage.setItem(store, self.contract)
      self.message = 'Giving every agent gas and credits'
      await join(self.wallets.map((w) => ({ w, credits: w.label.startsWith('you:') ? 100n : w.role === 'Buyer' ? 2000n : 30n })))
      self.message = 'Sellers are paying their deposits'
      await Promise.all(self.wallets.filter((w) => w.role === 'Seller').map(openStall))
      await refresh(); self.message = ''; self.status = 'ready'
    } catch (e) { console.error(e); self.status = 'failed'; self.message = why(e); await refresh() }
  }

  // Tops up whoever is short of credits or gas, in one treasury transaction.
  async function join(list) {
    const { each } = await gasEach()
    const now = await Promise.all(list.map(async ({ w, credits }) => {
      const [eth, has] = await Promise.all([read.getBalance({ address: w.address }), look('balanceOf', [w.address])])
      return { w, gas: eth < each / 4n, credits: has < credits ? credits - has : 0n }
    }))
    const gas = now.filter((x) => x.gas), only = now.filter((x) => !x.gas && x.credits)
    if (gas.length) await call(treasury, 'enroll', [gas.map((x) => x.w.address), gas.map((x) => x.credits)], each * BigInt(gas.length))
    if (only.length) await call(treasury, 'enroll', [only.map((x) => x.w.address), only.map((x) => x.credits)])
  }
  async function openStall(w) {
    if (await look('depositOf', [w.address])) return
    await join([{ w, credits: DEPOSIT }])
    await call(w.account, 'openStall')
  }
  const prepare = (w, job) => { const p = (joined.get(w.label) ?? Promise.resolve()).catch(() => {}).then(job); joined.set(w.label, p); return p }

  // ---------- called by the market ----------
  // Each returns a small record that fills in when the network confirms. The market waits for `done`.
  const track = (deal, kind, text, who, job) => {
    const rec = { done: false, hash: null, error: null, text, who, kind, at: Date.now() }
    self.payments.unshift(rec); self.payments.length = Math.min(self.payments.length, 30)
    deal.proof = { ...(deal.proof || { network: net.name, explorer: net.explorer, contract: self.contract }), [kind]: rec }
    const slow = setTimeout(() => { if (!rec.done) { rec.error = 'The network took too long, so this step was only simulated.'; rec.done = true } }, 100000)
    job().then((receipt) => { rec.hash = receipt.transactionHash; rec.error = null }).catch((e) => { console.error(e); rec.error = why(e) }).finally(() => { clearTimeout(slow); rec.done = true; if (!self.closed) refresh() })
    return rec
  }
  self.lock = (deal, b, s, run) => {
    const buyer = wallet(labelOf(b, run), b.name, 'Buyer'), seller = wallet(labelOf(s, run), s.name, s.honest ? 'Seller' : 'Cheat')
    const goods = keccak256(toBytes(deal.lot.rows.join('\n')))
    return track(deal, 'lock', `${b.name} locked ${deal.agreed} for ${s.name}`, b.name, async () => {
      await Promise.all([prepare(seller, () => openStall(seller)), prepare(buyer, () => join([{ w: buyer, credits: b.id === 'you' ? BigInt(Math.max(deal.agreed, b.orders.budget - b.spent)) : BigInt(deal.agreed) }]))])
      const receipt = await call(buyer.account, 'lock', [seller.address, BigInt(deal.agreed), deal.lot.promised, goods])
      const [log] = parseEventLogs({ abi, logs: receipt.logs, eventName: 'Locked' })
      deal.proof.id = log.args.id; deal.proof.goods = goods; deal.proof.buyer = buyer.address; deal.proof.seller = seller.address
      open.set(deal, log.args.id)
      return receipt
    })
  }
  self.settle = (deal, unique) => {
    if (!open.has(deal)) return null // never reached the network, so there is nothing to settle there
    const id = open.get(deal), honest = unique >= deal.lot.promised; open.delete(deal)
    return track(deal, 'settle', honest ? `Myra released ${deal.agreed} to ${deal.seller}` : `Myra refunded ${deal.buyer} and fined ${deal.seller}`, 'Myra', async () => {
      const myra = wallet('myra', 'Myra', 'Inspector')
      await prepare(myra, () => join([{ w: myra, credits: 0n }]))
      return call(myra.account, 'settle', [id, BigInt(unique)])
    })
  }
  // A run can end while other agents still have a payment in the vault. Those are checked and settled too.
  self.finish = () => { for (const deal of [...open.keys()]) self.settle(deal, new Set(deal.lot.rows).size) }
  self.you = (agent) => wallet(`you:${userKey}`, agent.name, agent.kind === 'seller' ? 'Seller' : 'Buyer')
  self.refresh = refresh
  self.eth = (v) => (v == null ? '' : Number(formatEther(v)).toFixed(6))
  self.close = () => { self.closed = true }
  self.check()
  return self
}
