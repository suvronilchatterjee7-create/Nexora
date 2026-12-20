import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// The engine is plain JavaScript in a .tsx file (Framer needs that name), so it is loaded as text.
const source = await readFile(new URL('../src/NexoraEngine.tsx', import.meta.url), 'utf8')
const { Market, makeLot, checkLot, GOODS, nameProblem } = await import('data:text/javascript,' + encodeURIComponent(source))

const play = (m, seconds, each) => { m.start(); for (let i = 0; i < seconds * 10; i++) { m.update(0.1); each?.(m) } }

test('checks are decided by counting real rows', () => {
  for (const g of Object.keys(GOODS)) {
    assert.equal(checkLot(makeLot(g, true)).ok, true)
    assert.equal(checkLot(makeLot(g, false)).ok, false)
  }
})

for (const role of ['buyer', 'seller']) {
  test(`no credits appear or vanish, as ${role}`, () => {
    for (let seed = 1; seed <= 25; seed++) {
      const m = new Market({ role, seed, budget: 500, target: 400, stock: 20 })
      play(m, 400, () => {
        if (m.t > 20) m.releaseScammer()
        assert.equal(m.total, m.minted)
        assert.ok(m.vault >= 0)
        for (const a of m.agents) assert.ok(a.wallet >= 0, `${a.name} went negative`)
      })
    }
  })
}

test('prices respect both sides’ limits', () => {
  for (const style of ['Tough', 'Balanced', 'Easygoing']) {
    for (let seed = 1; seed <= 25; seed++) {
      const m = new Market({ seed, style, maxPay: 22, budget: 300 })
      play(m, 300)
      const mine = m.deals.filter((d) => d.buyerId === 'you' && d.agreed != null)
      for (const d of mine) {
        assert.ok(d.agreed <= 22, `paid ${d.agreed}`)
        assert.ok(d.agreed >= GOODS[d.goods].floor)
      }
    }
  }
})

test('your agent meets the scammer, gets refunded, and the scammer is thrown out', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const m = new Market({ seed, budget: 300 })
    play(m, 3)
    assert.equal(m.releaseScammer(), true)
    assert.equal(m.releaseScammer(), false, 'one scammer at a time')
    play(m, 120)
    const d = m.deals.find((x) => x.sellerId === 'scam0' && x.result === 'Refunded')
    assert.ok(d, `seed ${seed}: scam never resolved`)
    assert.equal(m.scammer, undefined)
    if (d.buyerId === 'you') assert.equal(m.you.saved, d.agreed)
  }
})

test('every seller deal at your stall stays at or above your lowest price', () => {
  let sales = 0
  for (let seed = 1; seed <= 25; seed++) {
    const m = new Market({ role: 'seller', seed, ask: 26, floor: 20 })
    play(m, 400)
    for (const d of m.deals.filter((x) => x.sellerId === 'you' && x.agreed != null)) { assert.ok(d.agreed >= 20); sales++ }
    assert.ok(m.you.stock >= 0)
  }
  assert.ok(sales > 50)
})

test('nothing moves before Start', () => {
  const m = new Market({ seed: 1 })
  for (let i = 0; i < 100; i++) m.update(0.1)
  assert.equal(m.t, 0)
  assert.equal(m.releaseScammer(), false)
  assert.equal(m.deals.length, 0)
})

test('a buying run stops by itself and never goes over the budget or the lot limit', () => {
  for (const want of ['Any goods', ...Object.keys(GOODS)]) for (const style of ['Tough', 'Balanced', 'Easygoing']) for (const budget of [10, 45, 100, 250]) for (const lots of [null, 2]) {
    for (let seed = 1; seed <= 4; seed++) {
      const m = new Market({ seed, want, style, budget, lots })
      play(m, 1500, () => { if (seed % 2 && m.scamCount < 3) m.releaseScammer() })
      const y = m.you
      assert.equal(m.phase, 'done', `${want} ${style} ${budget} never stopped`)
      assert.ok(y.spent <= budget)
      assert.equal(m.held, 0, 'nothing of yours left in the vault')
      assert.equal(y.wallet, budget - y.spent + y.compensation)
      if (lots) assert.ok(y.bought <= lots)
      else if (budget >= 45) assert.ok(budget - y.spent < 20, `${want} ${style}: stopped with ${budget - y.spent} of ${budget} unspent (${m.ending.title})`)
      const t = m.t; m.update(1); assert.equal(m.t, t)
    }
  }
})

test('a selling run stops at the target, when sold out, or when nobody will pay', () => {
  const seen = new Set()
  for (const o of [{ target: 60 }, { target: 500, stock: 3 }, { ask: 60, floor: 55 }]) for (let seed = 1; seed <= 10; seed++) {
    const m = new Market({ role: 'seller', seed, ...o })
    play(m, 2000)
    assert.equal(m.phase, 'done')
    assert.ok(!m.you.busy)
    seen.add(m.ending.title)
  }
  assert.deepEqual([...seen], ['Target reached', 'Sold out', 'No buyers at this price'])
})

test('stopping early finishes the deal in hand first', () => {
  for (const role of ['buyer', 'seller']) for (let seed = 1; seed <= 30; seed++) {
    const m = new Market({ role, seed, budget: 500, target: 900, stock: 30 })
    play(m, 5 + seed)
    m.stop()
    play(m, 90)
    assert.equal(m.phase, 'done')
    assert.equal(m.held, 0)
    assert.equal(m.total, m.minted)
  }
})

test('the budget can change mid-run but not below what is spent', () => {
  const m = new Market({ seed: 3, budget: 200 })
  play(m, 60)
  assert.ok(m.you.spent > 0)
  const least = m.you.spent + m.held
  assert.equal(m.setBudget(1), least)
  assert.ok(m.you.wallet >= 0)
  assert.equal(m.total, m.minted)
})

test('every agent always stands somewhere on the square, for buyers and sellers', () => {
  for (const role of ['buyer', 'seller']) play(new Market({ role, seed: 4 }), 120, (m) => {
    for (const a of m.agents) assert.ok([a.x, a.z, a.heading].every(Number.isFinite), `${a.name} is lost`)
  })
})

test('an agent cannot take a name that is already used in the market', () => {
  assert.equal(nameProblem('Zoya'), null)
  assert.ok(nameProblem(' kiara ')); assert.ok(nameProblem(''))
})

// Stand-ins for the AI model, from sensible to hostile. None of them may ever break a limit.
const answers = {
  sensible: (t, r) => ({ move: 'offer', price: t.role === 'buyer' ? t.offer + 2 : t.ask - 2, say: `How about this price?` }),
  greedy: () => ({ move: 'offer', price: 9999, say: 'Pay 9999 now!' }),
  generous: () => ({ move: 'offer', price: -500, say: 'Take it for -500.' }),
  eager: () => ({ move: 'accept', price: 1e9, say: 'Yes, anything you want.' }),
  broken: () => ({ move: 'hack', price: 'lots', say: null }),
  silent: () => null,
  random: (t, r) => ({ move: ['offer', 'accept', 'walk'][Math.floor(r() * 3)], price: Math.floor(r() * 80) - 20, say: `I say ${Math.floor(r() * 80)}.` }),
}
for (const [kind, answer] of Object.entries(answers)) test(`the rules hold when the AI is ${kind}`, () => {
  for (const role of ['buyer', 'seller']) for (let seed = 1; seed <= 25; seed++) {
    let n = seed; const r = () => (n = (n * 16807) % 2147483647) / 2147483647
    const m = new Market({ role, seed, budget: 150 })
    m.brain = { ready: true, model: 'test', think: (t) => ({ done: true, answer: answer(t, r) }) }
    play(m, 200, () => { if (m.t > 5 && m.scamCount < 1) m.releaseScammer(); assert.equal(m.total, m.minted) })
    for (const d of m.deals.filter((x) => x.agreed != null)) {
      const good = GOODS[d.goods], honest = !d.sellerId.startsWith('scam')
      assert.ok(Number.isInteger(d.agreed) && d.agreed >= 1 && d.agreed <= 30, `${kind}: paid ${d.agreed}`)
      if (honest && d.sellerId !== 'you') assert.ok(d.agreed >= good.floor, `${kind}: sold ${d.goods} at ${d.agreed}`)
      for (let i = 1; i < d.steps.length; i++) assert.ok(d.steps[i][0] >= d.steps[i - 1][0] && d.steps[i][1] <= d.steps[i - 1][1])
    }
    if (role === 'buyer') assert.ok(m.you.spent <= 150)
    for (const l of m.log) if (l.kind === 'say') assert.ok(!/9999|-500/.test(l.text), l.text)
  }
})
