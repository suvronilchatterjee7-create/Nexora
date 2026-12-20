// A shared pot of test ETH. Someone tops it up once from a faucet, and each account can then claim a small share,
// so ordinary users never have to visit a faucet. Base Sepolia only: the key is made here and must never hold real ETH.
import { createPublicClient, createWalletClient, fallback, http, formatEther, isAddress } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { baseSepolia } from 'viem/chains'

const DAILY_TOTAL = 60, PER_USER = 2, SETUP_GAS = 18_500_000n, SPENDING = 330n * 10n ** 11n, MOST = 10n ** 15n

export function createFunder(db, { chain = baseSepolia, transport = fallback([http('https://sepolia.base.org'), http('https://base-sepolia-rpc.publicnode.com')]) } = {}) {
  const read = createPublicClient({ chain, transport })
  let account, line = Promise.resolve()
  const wallet = async () => {
    if (account) return account
    await db.query('insert into funder(id, private_key) values (1, $1) on conflict do nothing', [generatePrivateKey()])
    const [row] = await db.query('select private_key from funder where id = 1')
    return (account = privateKeyToAccount(row.private_key))
  }
  // Enough to set up the contract and every agent at today's gas price, with a little spare.
  const share = async () => { const n = ((await read.getGasPrice()) * SETUP_GAS + SPENDING) * 13n / 10n; return n > MOST ? MOST : n }
  const used = async (user) => {
    const [mine] = await db.query(`select count(*)::int as n from grants where user_id = $1 and at > now() - interval '1 day'`, [user.id])
    const [all] = await db.query(`select count(*)::int as n from grants where at > now() - interval '1 day'`)
    return { mine: mine.n, all: all.n }
  }

  async function status(user) {
    const me = await wallet(), { mine, all } = await used(user)
    try {
      const [eth, each] = await Promise.all([read.getBalance({ address: me.address }), share()])
      return { address: me.address, balance: formatEther(eth), share: formatEther(each), available: eth > each + each / 10n && mine < PER_USER && all < DAILY_TOTAL, reason: mine >= PER_USER ? 'claimed' : all >= DAILY_TOTAL ? 'busy' : eth > each + each / 10n ? null : 'empty' }
    } catch { return { address: me.address, balance: null, share: null, available: false, reason: 'offline' } }
  }

  const fees = async () => {
    if (chain.id !== baseSepolia.id) return {}
    const tip = 1_500_000n, { baseFeePerGas } = await read.getBlock()
    return { maxPriorityFeePerGas: tip, maxFeePerGas: baseFeePerGas * 2n + tip }
  }

  // One at a time, so two claims never use the same transaction number.
  const give = (user, address) => (line = line.catch(() => {}).then(async () => {
    if (typeof address !== 'string' || !isAddress(address)) return { error: 'That is not a valid wallet address.', status: 400 }
    const now = await status(user)
    if (!now.available) return { error: { claimed: 'You have already claimed test ETH today.', busy: 'The shared test ETH has reached its daily limit.', empty: 'The shared test ETH has run out.', offline: 'Base Sepolia did not answer.' }[now.reason], status: 409 }
    const me = await wallet(), value = await share()
    // Written down first, so a double click or a crash can never pay twice.
    const [g] = await db.query(`insert into grants(user_id, address, wei) select $1, $2, $3 where (select count(*) from grants where user_id = $1 and at > now() - interval '1 day') < $4 returning id`, [user.id, address, String(value), PER_USER])
    if (!g) return { error: 'You have already claimed test ETH today.', status: 409 }
    let hash
    try {
      hash = await createWalletClient({ account: me, chain, transport }).sendTransaction({ to: address, value, ...(await fees()) })
    } catch (e) {
      console.error('[nexora gas]', e.shortMessage || e.message)
      await db.query('delete from grants where id = $1', [g.id]) // nothing was sent
      return { error: 'The test ETH could not be sent. Please try again.', status: 502 }
    }
    await db.query('update grants set tx_hash = $2 where id = $1', [g.id, hash])
    return { hash, amount: formatEther(value) }
  }))
  return { status, give }
}
