// @ts-nocheck
// Nexora: the market rules and the 3D square. Used by the other components; it draws nothing by itself.
// Simulated: the bots follow rules and the credits live in memory.
// The market itself: agents, haggling, escrow, checks and penalties.
// No graphics and no DOM in here, so it can be tested on its own (see test/).
// Simulated: rule-based agents and an in-memory ledger. No LLM, no blockchain yet.

export const GOODS = {
  'Weather rows': { rows: 500, ask: 26, floor: 18, pitch: ['and they came in this morning.', 'with every hour and every ward.'] },
  'Road map tiles': { rows: 320, ask: 28, floor: 20, pitch: ['right down to the last lane.', 'and nobody else has the new flyover.'] },
  'Price lists': { rows: 240, ask: 20, floor: 13, pitch: ['for all of Gariahat, shop by shop.', 'and I updated them last night.'] },
}

// Share of the asking price a buyer opens at, and how much of the gap it closes each round.
export const STYLES = {
  Tough: { open: 0.55, step: 0.28 },
  Balanced: { open: 0.68, step: 0.42 },
  Easygoing: { open: 0.82, step: 0.6 },
}

export const DEPOSIT = 30

export const PITCHES = [
  { x: -5, z: -6.2, rot: 0 },
  { x: 0.8, z: -6.2, rot: 0 },
  { x: 6.6, z: -6.2, rot: 0 },
  { x: -9, z: -0.8, rot: Math.PI / 2 },
  { x: -9, z: 5, rot: Math.PI / 2 },
]
export const VAULT = { x: 1.6, z: 1.6 }
const SCAM_NAMES = ['Kunal', 'Samar', 'Neel', 'Rocky', 'Dev']
export const NAME_IDEAS = ['Arya', 'Ishaan', 'Navya', 'Reyansh', 'Tara', 'Advik', 'Rhea', 'Arjun', 'Saanvi', 'Vivaan']
const TAKEN = ['Aarav', 'Kiara', 'Vihaan', 'Kabir', 'Anaya', 'Myra', ...SCAM_NAMES]
// Why this can't be your agent's name, or null when it is fine.
export function nameProblem(name) {
  const n = name.trim().toLowerCase()
  if (!n) return 'Give your agent a name first.'
  return TAKEN.some((t) => t.toLowerCase() === n) ? `${name.trim()} already works in the market, so pick another name.` : null
}
const WALK_SPEED = 3.4

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// A lot is real data, so the inspector can check it with code instead of opinion.
export function makeLot(goods, honest) {
  const promised = GOODS[goods].rows
  const real = honest ? promised : Math.round(promised * 0.42)
  // A fake lot is padded with repeats to look full at a glance.
  return { goods, promised, rows: Array.from({ length: promised }, (_, i) => `${goods}#${i % real}`) }
}
export function checkLot(lot) {
  const unique = new Set(lot.rows).size
  return { unique, promised: lot.promised, ok: unique >= lot.promised }
}

const local = (p, dx, dz) => ({
  x: p.x + dx * Math.cos(p.rot) + dz * Math.sin(p.rot),
  z: p.z - dx * Math.sin(p.rot) + dz * Math.cos(p.rot),
})

export class Market {
  constructor({ role = 'buyer', agentName = 'Arya', want = 'Any goods', maxPay = 30, budget = 100, lots = null, style = 'Balanced', goods = 'Weather rows', ask = 26, floor = 20, target = 100, stock = 8, seed = Date.now() } = {}) {
    this.key = `${seed}-${Math.random()}`
    this.rand = rng(seed)
    this.role = role
    this.t = 0
    this.speed = 1
    this.paused = false
    this.phase = 'ready' // ready, then running, then done
    this.ending = null
    this.stopping = false
    this.vault = 0
    this.minted = 0
    this.agents = []
    this.deals = []
    this.log = []
    this.fx = []
    this.queue = []
    this.procs = []
    this.nextId = 1
    this.scamCount = 0
    this.scamReadyAt = 0

    this.addSeller('aarav', 'Aarav', '#3DA5F5', 0, 'Weather rows', { stock: 40 })
    this.addSeller('kiara', 'Kiara', '#FFC02E', 1, 'Road map tiles', { stock: 40 })
    this.addSeller('vihaan', 'Vihaan', '#12508F', 2, 'Price lists', { stock: 40 })
    this.addBuyer('kabir', 'Kabir', '#9DB4CC', { x: -3, z: 6.5 }, 2000, { want: 'Any goods', maxPay: 27, style: 'Tough' })
    this.addBuyer('anaya', 'Anaya', '#FF9D4D', { x: 7.5, z: 4.5 }, 2000, { want: 'Any goods', maxPay: 30, style: 'Easygoing' })

    if (role === 'buyer') this.you = this.addBuyer('you', agentName, '#2170D9', { x: 3, z: 7 }, budget, { want, maxPay, style, budget, lots })
    else this.you = this.addSeller('you', agentName, '#2170D9', 3, goods, { ask, floor, stock })
    this.you.fails = 0
    if (role === 'seller') { this.you.goal = target; this.run(this.sellerWatch()) }

    this.inspector = this.addAgent({ id: 'myra', name: 'Myra', kind: 'inspector', color: '#FFFFFF', x: 4.6, z: 0.4, home: { x: 4.6, z: 0.4 }, wallet: 0, rep: 99, status: 'Waiting for goods to check' })
    this.run(this.inspectorLoop())
  }

  // ---------- setup ----------
  addAgent(a) {
    const agent = { wallet: 0, deposit: 0, rep: 60, heading: 0, moving: false, say: null, status: '', ...a }
    this.minted += agent.wallet + agent.deposit
    this.agents.push(agent)
    return agent
  }
  addBuyer(id, name, color, home, wallet, orders) {
    const b = this.addAgent({ id, name, kind: 'buyer', color, ...home, home, wallet, orders: { ...orders }, rep: 60, avoid: {}, spent: 0, bought: 0, saved: 0, refunds: 0, compensation: 0, status: id === 'you' ? 'Ready to start' : 'Looking around' })
    this.run(this.buyerLoop(b))
    return b
  }
  addSeller(id, name, color, pitch, goods, { ask, floor, honest = true, rep = 70, stock = 8 } = {}) {
    const p = PITCHES[pitch]
    const at = local(p, 0, -1.15)
    return this.addAgent({ id, name, kind: 'seller', color, ...at, heading: p.rot, pitch, goods, honest, rep, stock, startStock: stock, ask: ask ?? GOODS[goods].ask, floor: floor ?? GOODS[goods].floor, deposit: DEPOSIT, open: true, busy: null, earned: 0, sales: 0, status: 'Open for business' })
  }

  // ---------- tiny script runner: each agent is a generator ----------
  run(gen) { this.procs.push({ gen, ready: null }) }
  wait(s) { const end = this.t + s; return () => this.t >= end }
  walk(a, to, face) {
    a.target = { ...to, face }
    return () => !a.target
  }

  // ---------- starting, and stopping when the goal is reached ----------
  get live() { return this.phase === 'running' && !this.paused }
  start() { if (this.phase === 'ready') this.phase = 'running' }
  // Ask for an early stop. A deal already under way is finished first, so no credits are stranded.
  stop() { if (this.phase === 'running') { this.stopping = true; this.paused = false } }

  get held() { return this.deals.reduce((n, d) => n + (d.buyerId === 'you' && d.result === 'In escrow' ? d.agreed : 0), 0) }
  // The wallet follows the budget. It can't drop below what is already spent or locked.
  setBudget(n) {
    const y = this.you, next = Math.max(n, y.spent + this.held), change = next - y.orders.budget
    y.orders.budget = next; y.wallet += change; this.minted += change
    return next
  }
  finish(title, text) {
    if (!this.ending) this.ending = { title, text, at: this.t + 2.5 } // long enough for coins to land
  }

  // Why your buyer should stop now, or null to carry on.
  buyerGoal() {
    const y = this.you, o = y.orders, left = o.budget - y.spent
    if (this.stopping) return ['Run ended', 'You stopped it early.']
    if (left <= 0) return ['Budget reached', 'Every credit is spent.']
    if (o.lots && y.bought >= o.lots) return ['All lots bought', `${y.name} bought the ${o.lots} you asked for.`]
    const stalls = this.agents.filter((s) => s.kind === 'seller' && s.honest && s.stock > 0 && (o.want === 'Any goods' || o.want === s.goods))
    if (!stalls.length) return ['Sold out', 'No stall has those goods left.']
    const lowest = Math.min(...stalls.map((s) => s.floor))
    if (left < lowest) return ['Budget reached', `The last ${left} can’t cover another deal.`]
    if (o.maxPay < lowest || y.fails >= 3) return ['No deal possible', `No stall would sell for ${Math.min(left, o.maxPay)} or less. Raise the most you’ll pay per deal.`]
    return null
  }
  *sellerWatch() {
    const y = this.you
    yield () => !y.busy && (this.stopping || y.earned >= y.goal || y.stock <= 0 || y.fails >= 4)
    y.open = y.stock > 0
    if (y.earned >= y.goal) this.finish('Target reached', `${y.name} earned ${y.earned} credits.`)
    else if (this.stopping) this.finish('Run ended', 'You stopped it early.')
    else if (y.stock <= 0) this.finish('Sold out', `Every lot is sold, ${y.goal - y.earned} credits short of the target.`)
    else this.finish('No buyers at this price', `Four in a row walked away. Lower the least you’ll take from ${y.floor}.`)
    y.status = 'Finished'
  }

  update(realDt) {
    if (!this.live) return
    let left = Math.min(realDt, 0.5) * this.speed
    while (left > 1e-6) {
      const dt = Math.min(left, 0.05)
      left -= dt
      this.step(dt)
      if (this.ending && this.t >= this.ending.at) {
        this.phase = 'done'
        for (const a of this.agents) a.say = null
        return
      }
    }
  }
  step(dt) {
    this.t += dt
    for (const a of this.agents) {
      this.move(a, dt)
      if (a.say && this.t > a.say.until) a.say = null
    }
    for (const p of [...this.procs]) {
      if (p.ready && !p.ready()) continue
      const r = p.gen.next()
      if (r.done) this.procs.splice(this.procs.indexOf(p), 1)
      else p.ready = r.value
    }
  }
  move(a, dt) {
    if (!a.target) { a.moving = false; return }
    const dx = a.target.x - a.x, dz = a.target.z - a.z
    const d = Math.hypot(dx, dz), go = WALK_SPEED * dt
    if (d <= go) {
      a.x = a.target.x; a.z = a.target.z
      if (a.target.face != null) a.heading = a.target.face
      a.target = null; a.moving = false
      return
    }
    let vx = dx / d, vz = dz / d
    // Walk around the vault rather than through it.
    const ox = a.x - VAULT.x, oz = a.z - VAULT.z, od = Math.hypot(ox, oz)
    if (od < 2.2 && d > 0.8 && vx * ox + vz * oz < 0) {
      const side = vx * -oz + vz * ox >= 0 ? 1 : -1
      vx = (-oz / od) * side + (ox / od) * 0.35; vz = (ox / od) * side + (oz / od) * 0.35
      const n = Math.hypot(vx, vz); vx /= n; vz /= n
    }
    a.x += vx * go; a.z += vz * go
    a.heading = Math.atan2(vx, vz)
    a.moving = true
  }

  // ---------- talking ----------
  speak(a, text, partner, hold = 2.6, about = partner?.id) {
    a.say = { text, until: this.t + hold }
    if (partner) partner.say = null
    this.note(a.name, text, 'say', a.id, about)
  }
  // Whose feed an inspector line belongs in: yours if you are in the deal.
  side(b, s) { return b.id === 'you' ? b.id : s.id }
  note(who, text, kind, id, partner) {
    this.log.push({ n: this.nextId++, t: this.t, who, text, kind, id, partner })
    if (this.log.length > 400) this.log.shift()
  }
  coins(from, to, amount) {
    this.fx.push({ from, to, amount })
    if (this.fx.length > 20) this.fx.shift()
  }
  pick(list) { return list[Math.floor(this.rand() * list.length)] }

  // ---------- buyers ----------
  limit(b) { return Math.min(b.orders.maxPay, b.wallet, b.orders.budget ? b.orders.budget - b.spent : Infinity) }

  choose(b) {
    const scam = this.agents.find((s) => s.kind === 'seller' && !s.honest && s.open && !s.busy)
    if (scam && this.limit(b) >= scam.floor) {
      const mine = b.id === 'you'
      const yoursWantsIt = this.role === 'buyer' && this.limit(this.you) >= scam.floor
      if (mine || !yoursWantsIt || this.t - scam.since > 40) return scam
    }
    const ok = this.agents.filter((s) => s.kind === 'seller' && s.honest && s.open && !s.busy && s.stock > 0
      && (b.orders.want === 'Any goods' || b.orders.want === s.goods) && !(b.avoid[s.id] > this.t)
      && (b.id !== 'you' || s.floor <= this.limit(b)) // your agent skips stalls it can no longer afford
      && !(s.id === 'you' && this.ending))
    if (!ok.length) return null
    const you = ok.find((s) => s.id === 'you')
    if (this.stopping && you) return this.pick(ok.filter((s) => s !== you)) ?? null
    if (you && this.rand() < 0.55) return you
    return this.pick(ok)
  }

  *buyerLoop(b) {
    yield this.wait(b.id === 'you' ? 1 : 2 + this.rand() * 4)
    for (;;) {
      if (b.id === 'you') {
        const goal = this.buyerGoal()
        if (goal) { this.finish(...goal); b.status = 'Finished'; return }
      } else if (this.limit(b) < 10) { b.status = 'Out of credits'; yield this.wait(1); continue }
      const s = this.choose(b)
      if (!s) { b.status = 'Looking around'; yield this.wait(1); continue }
      s.busy = b.id
      b.status = `Walking to ${s.name}’s stall`
      const p = PITCHES[s.pitch]
      yield this.walk(b, local(p, -0.55, 1.75), p.rot + Math.PI)
      const deal = { id: this.nextId++, goods: s.goods, seller: s.name, sellerId: s.id, buyer: b.name, buyerId: b.id, asked: s.ask, offered: null, agreed: null, check: 'Not yet', result: 'Haggling', lot: null, finished: false, steps: [] }
      this.deals.push(deal)
      if (this.deals.length > 200) this.deals.shift()
      b.status = `Haggling with ${s.name}`
      s.status = `Haggling with ${b.name}`
      const price = yield* (this.brain ? this.haggleAI(b, s, deal) : this.haggle(b, s, deal))
      if (price == null) {
        deal.check = 'None'; deal.result = 'Walked away'; deal.finished = true
        b.avoid[s.id] = this.t + 25
        for (const a of [b, s]) if (a.id === 'you') a.fails++
        s.busy = null; s.status = 'Open for business'
        yield this.walk(b, b.home)
        yield this.wait(1 + this.rand() * 2)
        continue
      }
      deal.agreed = price
      for (const a of [b, s]) if (a.id === 'you') a.fails = 0
      deal.lot = makeLot(s.goods, s.honest)
      s.stock--
      b.status = 'Paying into the vault'
      s.status = 'Waiting for the check'
      const slot = { you: [-1.9, 1.2], kabir: [-0.4, 2.2], anaya: [1.6, 1.7] }[b.id]
      yield this.walk(b, { x: VAULT.x + slot[0], z: VAULT.z + slot[1] }, Math.atan2(-slot[0], -slot[1]))
      // With a blockchain connected, the buyer signs this payment and everyone waits for the network to confirm it.
      const signed = this.chain?.lock(deal, b, s, this.key)
      if (signed) { b.status = 'Signing the payment'; yield () => signed.done }
      b.wallet -= price
      this.vault += price
      deal.result = 'In escrow'; deal.check = 'Waiting'
      this.coins(b.id, 'vault', price)
      this.note('Vault', `${price} credits from ${b.name} locked until the check.`, 'money', b.id, s.id)
      b.status = 'Waiting for the check'
      this.queue.push({ deal, b, s })
      yield () => deal.finished
      yield this.wait(1.2)
      yield this.walk(b, b.home)
      b.status = 'Looking around'
      yield this.wait(1 + this.rand() * 3)
    }
  }

  *haggle(b, s, deal) {
    const style = STYLES[b.orders.style]
    const limit = this.limit(b)
    const lot = GOODS[s.goods]
    const floor = Math.min(s.floor, s.ask)
    const beat = () => this.wait(1.9)
    let ask = s.ask
    deal.asked = ask
    // Low reputation earns a lower opening offer.
    const open = style.open - (s.rep < 40 ? 0.08 : 0)
    let offer = Math.max(1, Math.min(limit, Math.round(ask * open)))
    deal.offered = offer
    const mark = () => deal.steps.push([offer, ask])
    mark()
    this.speak(b, `${lot.rows} ${s.goods.toLowerCase()}? I’ll give you ${offer}.`, s)
    yield beat()
    this.speak(s, s.honest ? `I want ${ask}, ${this.pick(lot.pitch)}` : `${ask} is the best price here, trust me.`, b)
    yield beat()
    for (let round = 0; round < 6; round++) {
      if (ask <= limit && ask - offer <= 2) {
        this.speak(b, `Deal at ${ask}. Myra checks it first.`, s)
        yield beat()
        return ask
      }
      const was = offer
      offer = Math.min(limit, offer + Math.max(1, Math.round((ask - offer) * style.step)))
      if (offer === was && ask > limit && round > 3) {
        this.speak(b, `I’ll walk, because ${limit} is my limit.`, s)
        yield beat()
        this.note('Market', `${b.name} walked away from ${s.name}.`, 'event', b.id, s.id)
        return null
      }
      this.speak(b, offer === was ? this.pick([`${offer} is my limit.`, `${offer} is all I can do.`, `I can’t go past ${offer}.`]) : round ? `I can go up to ${offer}.` : `${offer}, if the goods check out.`, s)
      mark()
      yield beat()
      const next = Math.max(floor, Math.min(ask - 1, Math.round(ask - (ask - Math.max(offer, floor)) * 0.45)))
      if (offer >= next) {
        this.speak(s, `${offer} works, so we have a deal.`, b)
        yield beat()
        return offer
      }
      if (next === ask && ask === floor && round > 2) {
        this.speak(s, `I can’t go under ${floor}, sorry.`, b)
        yield beat()
        this.note('Market', `${s.name} turned ${b.name} down at ${offer}.`, 'event', s.id, b.id)
        return null
      }
      ask = next
      mark()
      this.speak(s, ask === floor ? `${ask}, and that’s my lowest.` : `I’ll take ${ask} from you.`, b)
      yield beat()
    }
    this.speak(b, 'We’re too far apart today.', s)
    yield beat()
    this.note('Market', `${b.name} and ${s.name} could not agree.`, 'event', b.id, s.id)
    return null
  }

  // The same bargain, with a language model choosing the prices and the words.
  // Whatever it answers, a buyer never goes over its limit and a seller never goes under its lowest price.
  *haggleAI(b, s, deal) {
    const style = STYLES[b.orders.style], limit = this.limit(b), floor = Math.min(s.floor, s.ask), rows = GOODS[s.goods].rows
    const history = [], brain = this.brain
    let ask = s.ask, offer = 0
    deal.asked = ask
    deal.ai = { model: brain.model, moves: 0, rules: 0, mine: 0 }
    const mark = () => deal.steps.push([offer, ask])
    const turn = function* (who, more) {
      who.status = `Thinking about ${who === b ? s.name : b.name}’s price`
      const rec = brain.think({ id: who.id, name: who.name, goods: s.goods, rows, ask, offer, history, yours: b.id === 'you' || s.id === 'you', ...more })
      yield () => rec.done
      who.status = `Haggling with ${who === b ? s.name : b.name}`
      const a = rec.answer, ok = a && ['offer', 'accept', 'walk'].includes(a.move) && Number.isFinite(a.price)
      deal.ai[ok ? 'moves' : 'rules']++
      if (ok && who.id === 'you') deal.ai.mine++
      return ok ? { move: a.move, price: Math.round(a.price), say: String(a.say ?? '') } : null
    }.bind(this)
    // Its own words are used only when every number in them is the agreed price or the size of the file.
    const line = (a, price, plain) => {
      const say = (a?.say ?? '').replace(/\s+/g, ' ').replace(/^["'\s]+|["'\s]+$/g, '')
      const numbers = say.replace(new RegExp(`\\b${rows}\\b(?=( \\w+){0,2} (rows|tiles|lists))`, 'g'), '').match(/-?\d[\d.,]*\d|-?\d/g) ?? []
      const spelled = /\b(ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|hundred|thousand)\b/i.test(say)
      return say.length >= 4 && say.length <= 110 && !spelled && numbers.every((n) => n === String(price)) ? say : plain
    }
    const talk = (who, to, price, say) => { history.push({ who: who.name, say, price }); this.speak(who, say, to) }
    const agree = function* (who, to, price, a) { talk(who, to, price, line(a, price, `${price} works, so we have a deal.`)); yield this.wait(1.9); return price }.bind(this)

    for (let round = 0; round < 6; round++) {
      // the buyer
      const hint = Math.max(1, Math.min(limit, Math.round(ask * (style.open - (s.rep < 40 ? 0.08 : 0)))))
      const a = yield* turn(b, { role: 'buyer', limit, style: b.orders.style, round, hint, other: s.name })
      if (round > 0 && a?.move === 'accept' && ask <= limit) return yield* agree(b, s, ask, a)
      if (round > 1 && a?.move === 'walk') {
        talk(b, s, offer, line(a, offer, 'That is too much for me, so I’ll walk.'))
        yield this.wait(1.9)
        this.note('Market', `${b.name} walked away from ${s.name}.`, 'event', b.id, s.id)
        return null
      }
      const rule = round ? offer + Math.max(1, Math.round((ask - offer) * style.step)) : hint
      let bid = a?.move === 'offer' ? a.price : rule
      if (!round) bid = Math.min(bid, Math.round(ask * 0.9)) // a first offer leaves room to bargain
      offer = Math.max(offer, 1, Math.min(limit, ask, bid))
      if (!round) deal.offered = offer
      mark()
      if (round && offer >= ask) return yield* agree(b, s, ask, null)
      talk(b, s, offer, line(a?.move === 'offer' ? a : null, offer, round ? `I can go up to ${offer}.` : `${rows} ${s.goods.toLowerCase()}? I’ll give you ${offer}.`))
      yield this.wait(1.9)

      // the seller
      const c = yield* turn(s, { role: 'seller', floor, honest: s.honest, round, other: b.name })
      if (c?.move === 'accept' && offer >= floor) return yield* agree(s, b, offer, c)
      const usual = Math.round(ask - (ask - Math.max(offer, floor)) * 0.45)
      ask = Math.max(floor, Math.min(ask, c?.move === 'offer' ? c.price : usual))
      mark()
      if (offer >= ask) return yield* agree(s, b, offer, null)
      talk(s, b, ask, line(c?.move === 'offer' ? c : null, ask, round ? `I’ll take ${ask} from you.` : `I want ${ask} for these.`))
      yield this.wait(1.9)
    }
    if (ask <= limit && ask - offer <= 2) return yield* agree(b, s, ask, null)
    talk(b, s, offer, 'We’re too far apart today.')
    yield this.wait(1.9)
    this.note('Market', `${b.name} and ${s.name} could not agree.`, 'event', b.id, s.id)
    return null
  }

  // ---------- the inspector, and settling up ----------
  *inspectorLoop() {
    const k = this.inspector
    for (;;) {
      if (!this.queue.length) {
        k.status = 'Waiting for goods to check'
        if (Math.hypot(k.x - k.home.x, k.z - k.home.z) > 0.1 && !k.target) yield this.walk(k, k.home, Math.PI / 4)
        else yield this.wait(0.2)
        continue
      }
      const { deal, b, s } = this.queue.shift()
      const p = PITCHES[s.pitch]
      k.status = `Checking ${s.name}’s goods`
      yield this.walk(k, local(p, 0.75, 1.75), p.rot + Math.PI)
      deal.check = 'Checking'
      k.checking = s.id
      this.speak(k, 'Counting every row…', s, 2.6, this.side(b, s))
      yield this.wait(2.4)
      k.checking = null
      const res = checkLot(deal.lot)
      deal.found = res.unique
      const proof = this.chain?.settle(deal, res.unique)
      if (proof) { k.status = 'Signing the result'; yield () => proof.done }
      if (res.ok) this.settle(deal, b, s, res)
      else this.punish(deal, b, s, res)
      yield this.wait(1.6)
    }
  }

  settle(deal, b, s, res) {
    this.vault -= deal.agreed
    s.wallet += deal.agreed
    s.earned += deal.agreed; s.sales++
    s.rep = Math.min(99, s.rep + 2)
    b.spent += deal.agreed; b.bought++
    deal.check = 'Passed'; deal.result = 'Paid'; deal.finished = true
    this.speak(this.inspector, `${res.unique} of ${res.promised} rows check out, so pay ${s.name}.`, null, 2.6, this.side(b, s))
    this.coins('vault', s.id, deal.agreed)
    this.note('Vault', `${deal.agreed} credits released to ${s.name}.`, 'money', b.id, s.id)
    s.busy = null
    s.status = s.stock > 0 ? 'Open for business' : 'Sold out'
  }

  punish(deal, b, s, res) {
    // Refund the buyer, then split the seller's deposit between the victim and the inspector.
    this.vault -= deal.agreed
    b.wallet += deal.agreed
    b.saved += deal.agreed; b.refunds++
    const half = Math.floor(s.deposit / 2)
    this.inspector.wallet += s.deposit - half
    b.wallet += half; b.compensation += half
    const lost = s.deposit
    s.deposit = 0; s.rep = 0; s.open = false; s.caught = true
    deal.check = 'Failed'; deal.result = 'Refunded'; deal.finished = true
    this.speak(this.inspector, `Only ${res.unique} of ${res.promised} are unique and the rest are copies!`, null, 3.6, this.side(b, s))
    this.coins('vault', b.id, deal.agreed)
    this.coins(s.id, b.id, half)
    this.coins(s.id, this.inspector.id, lost - half)
    this.note('Vault', `${deal.agreed} credits refunded to ${b.name}.`, 'good', b.id, s.id)
    this.note('Market', `${s.name} lost a ${lost} credit deposit: ${half} to ${b.name}, ${lost - half} to Myra.`, 'bad', b.id, s.id)
    s.status = 'Thrown out'
    this.run(this.expel(s))
  }

  *expel(s) {
    yield this.wait(1.6)
    this.speak(s, 'Alright, alright, I’m going.')
    yield this.wait(1.8)
    yield this.walk(s, { x: -10.6, z: 8.4 })
    s.gone = true
    this.agents.splice(this.agents.indexOf(s), 1)
    this.burned = (this.burned || 0) + s.wallet
    this.scamReadyAt = this.t + 1
  }

  // ---------- controls ----------
  get scammer() { return this.agents.find((a) => a.kind === 'seller' && !a.honest) }
  releaseScammer(pitch = 4) {
    if (this.phase !== 'running' || this.ending || this.scammer || this.t < this.scamReadyAt) return false
    const n = this.scamCount++
    const round = Math.floor(n / SCAM_NAMES.length)
    const want = this.role === 'buyer' && this.you.orders.want !== 'Any goods' ? this.you.orders.want : this.pick(Object.keys(GOODS))
    const g = GOODS[want]
    const s = this.addSeller(`scam${n}`, SCAM_NAMES[n % SCAM_NAMES.length] + (round ? ` ${round + 1}` : ''), '#C9302A', this.agents.some((a) => a.pitch === pitch) ? 4 : pitch, want,
      { honest: false, rep: 20, ask: Math.round(g.ask * 0.8), floor: Math.max(8, Math.round(g.ask * 0.5)) })
    s.since = this.t
    this.note('Market', `${s.name} opened a stall with a new wallet and no history.`, 'bad', s.id)
    return true
  }

  get total() {
    return this.vault + (this.burned || 0) + this.agents.reduce((n, a) => n + a.wallet + a.deposit, 0)
  }
}

// ---------- the 3D square ----------
const V = "0.180.0"
const THREE_URL = `https://esm.sh/three@${V}`
const ORBIT_URL = `https://esm.sh/three@${V}/examples/jsm/controls/OrbitControls.js`
let loading = null
export function loadThree() {
  // A host page can bundle the 3D library itself and work without a connection.
  if (!loading) loading = globalThis.nexoraThree ? globalThis.nexoraThree() : Promise.all([import(/* @vite-ignore */ THREE_URL), import(/* @vite-ignore */ ORBIT_URL)]).then(([T, O]) => ({ THREE: T, OrbitControls: O.OrbitControls }))
  return loading
}

// Sky colour for a time of day from 0 (morning) to 1 (evening). Navy text stays readable on all of them.
export function skyAt(t) {
  const stops = [[255, 236, 173], [189, 230, 255], [255, 196, 138]]
  const i = t < 0.5 ? 0 : 1, k = (t - i * 0.5) * 2
  return `rgb(${stops[i].map((c, n) => Math.round(c + (stops[i + 1][n] - c) * k)).join(",")})`
}

export const LABEL_CSS = `
.nx-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden;font-family:"Hanken Grotesk",sans-serif}
.nx-tag{position:absolute;top:0;left:0;width:0;height:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end}
.nx-name{all:unset;box-sizing:border-box;cursor:pointer;pointer-events:auto;flex:none;padding:3px 10px;border-radius:6px;background:#fff;color:#0B2F63;font-size:13px;font-weight:600;white-space:nowrap;box-shadow:0 1px 0 #0B2F6326}
.nx-name:hover,.nx-name:focus-visible{background:#FFDB4D}
.nx-tag.you .nx-name{background:#2170D9;color:#fff}
.nx-tag.caught .nx-name{background:#C9302A;color:#fff}
.nx-say{display:none;flex:none;width:max-content;max-width:210px;margin-bottom:7px;padding:8px 12px;border-radius:12px 12px 12px 2px;background:#0B2F63;color:#fff;font-size:14px;line-height:1.3;font-weight:400;text-wrap:balance}
.nx-say.on{display:block}
.nx-vault{position:absolute;top:0;left:0;margin:-26px 0 0 -40px;padding:3px 10px;border-radius:6px;background:#FFDB4D;color:#0B2F63;font-size:13px;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
.nx-small .nx-tag:not(.you):not(.caught):not(.near) .nx-name{font-size:0;padding:5px}
.nx-small .nx-tag:not(.you):not(.near) .nx-say{display:none}
.nx-small .nx-say{max-width:160px;font-size:13px}
`

export function mountMarket({ THREE, OrbitControls }, host, labels, getMarket, opts = {}) {
  const { onSelect = () => {}, parallax = false, still = false, zoom = 1 } = opts
  let shift = opts.shift || 0, lift = opts.lift || 0
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o })
  const block = (w, h, d, m, x = 0, y = 0, z = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    b.position.set(x, y + h / 2, z)
    b.castShadow = b.receiveShadow = true
    return b
  }
  const M = {
    wood: mat("#C99B68"), post: mat("#7D5F41"), white: mat("#FFFFFF"), dark: mat("#16325C"), leaf: mat("#2E9E6B"), leaf2: mat("#48B983"),
    stone: mat("#C3D3E0"), steel: mat("#2170D9", { roughness: 0.4, metalness: 0.25 }), brass: mat("#FFCB2E", { roughness: 0.35, metalness: 0.5 }), clay: mat("#D9744A"),
    bulb: mat("#FFF3C4", { emissive: "#FFC93C", emissiveIntensity: 0.2 }), blue: mat("#2170D9"), yellow: mat("#FFDB4D"), cable: mat("#16325C"),
  }

  function makeBot(color, kind) {
    const g = new THREE.Group()
    const body = mat(color), skin = mat("#F2F7FB")
    const limb = (leg, x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); leg.position.y -= y; p.add(leg); return p }
    const L = limb(block(0.26, 0.5, 0.3, M.dark), -0.17, 0.5), R = limb(block(0.26, 0.5, 0.3, M.dark), 0.17, 0.5)
    const aL = limb(block(0.18, 0.62, 0.24, body, 0, 0.58, 0), -0.48, 1.18), aR = limb(block(0.18, 0.62, 0.24, body, 0, 0.58, 0), 0.48, 1.18)
    const head = new THREE.Group()
    head.position.y = 1.28
    const eye = new THREE.MeshBasicMaterial({ color: kind === "scam" ? "#FF6A5E" : "#8FE3FF" })
    head.add(block(0.64, 0.56, 0.56, skin), block(0.46, 0.18, 0.04, M.dark, 0, 0.22, 0.29), block(0.08, 0.08, 0.03, eye, -0.11, 0.27, 0.31), block(0.08, 0.08, 0.03, eye, 0.11, 0.27, 0.31), block(0.05, 0.2, 0.05, M.dark, 0, 0.56, 0), block(0.12, 0.12, 0.12, body, 0, 0.74, 0))
    g.add(L, R, block(0.74, 0.74, 0.46, body, 0, 0.5, 0), aL, aR, head)
    if (kind === "inspector") {
      head.add(block(0.74, 0.08, 0.66, M.yellow, 0, 0.54, 0))
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 8, 20), M.brass)
      lens.position.set(0, -0.78, 0.3)
      aR.add(lens, block(0.06, 0.24, 0.06, M.post, 0, -0.74, 0.1))
    }
    g.userData = { L, R, aL, aR, head }
    return g
  }

  function makeStall(color, goods) {
    const g = new THREE.Group(), c = mat(color)
    for (const [x, z, h] of [[-1.75, -0.9, 2.95], [1.75, -0.9, 2.95], [-1.75, 0.95, 2.3], [1.75, 0.95, 2.3]]) g.add(block(0.12, h, 0.12, M.post, x, 0, z))
    g.add(block(3.5, 0.95, 0.85, M.wood, 0, 0, 0.45), block(3.66, 0.1, 1.02, M.post, 0, 0.95, 0.45))
    const roof = new THREE.Group(), n = 8, w = 4 / n
    for (let i = 0; i < n; i++) {
      const m = i % 2 ? M.white : c
      roof.add(block(w, 0.07, 2.5, m, -2 + w * (i + 0.5), 0, 0), block(w, 0.34, 0.06, m, -2 + w * (i + 0.5), -0.31, 1.24))
    }
    roof.position.set(0, 2.68, 0.1); roof.rotation.x = 0.3
    g.add(roof)
    const tint = { "Weather rows": ["#58B4F5", "#E3F3FF"], "Road map tiles": ["#FFB03A", "#FFF0CF"], "Price lists": ["#FFDB4D", "#FFFFFF"] }[goods]
    for (let i = 0; i < 4; i++) {
      const x = -1.2 + i * 0.8
      if (goods === "Road map tiles") for (let k = 0; k < 3; k++) g.add(block(0.5, 0.07, 0.5, mat(tint[k % 2]), x + k * 0.03, 1.05 + k * 0.08, 0.45))
      else if (goods === "Price lists") g.add(block(0.4, 0.14 + (i % 2) * 0.12, 0.54, mat(tint[1]), x, 1.05, 0.45), block(0.42, 0.04, 0.12, mat(tint[0]), x, 1.2 + (i % 2) * 0.12, 0.45))
      else g.add(block(0.46, 0.4, 0.46, mat(tint[i % 2]), x, 1.05, 0.45))
    }
    return g
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: still })
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.domElement.style.cssText = "display:block;position:absolute;inset:0;touch-action:pan-y;cursor:grab"
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 140)
  cam.position.set(24, 22, 24)
  cam.zoom = zoom
  const controls = new OrbitControls(cam, renderer.domElement)
  const centre = new THREE.Vector3(0, 0.4, 0)
  controls.target.copy(centre)
  controls.enableDamping = true
  controls.enableZoom = false // the page must still scroll over the canvas
  controls.enablePan = false
  controls.minPolarAngle = 0.55; controls.maxPolarAngle = 1.25

  const hemi = new THREE.HemisphereLight("#FFFFFF", "#8FB4D6", 2)
  const sun = new THREE.DirectionalLight("#FFF1D8", 2.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 })
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03
  scene.add(hemi, sun)

  // ground
  const W = 24, D = 20
  scene.add(block(W + 0.8, 0.5, D + 0.8, mat("#5B8CC4"), 0, -0.56, 0))
  const tile = new THREE.InstancedMesh(new THREE.BoxGeometry(0.97, 0.1, 0.97), mat("#FFFFFF"), W * D)
  tile.receiveShadow = true
  const mx = new THREE.Matrix4()
  for (let i = 0, k = 0; i < W; i++) for (let j = 0; j < D; j++, k++) {
    tile.setMatrixAt(k, mx.makeTranslation(i - W / 2 + 0.5, -0.05, j - D / 2 + 0.5))
    tile.setColorAt(k, new THREE.Color(["#F3F7FB", "#E6EEF6", "#FBFDFF"][(i * 7 + j * 13 + ((i * j) % 5)) % 3]))
  }
  scene.add(tile)

  const vault = new THREE.Group()
  vault.add(block(2.6, 0.28, 2.6, M.stone), block(1.8, 1.5, 1.8, M.steel, 0, 0.28, 0), block(2, 0.14, 2, M.brass, 0, 1.78, 0))
  const dial = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.08, 10, 28), M.brass)
  dial.position.set(0, 1.05, 0.93)
  const dial2 = dial.clone(); dial2.position.set(0.93, 1.05, 0); dial2.rotation.y = Math.PI / 2
  vault.add(dial, dial2); vault.position.set(VAULT.x, 0, VAULT.z)
  scene.add(vault)

  const tree = (x, z, s = 1) => {
    const g = new THREE.Group()
    g.add(block(0.24, 1.1, 0.24, M.post), block(1.3, 0.8, 1.3, M.leaf, 0, 1, 0), block(0.95, 0.65, 0.95, M.leaf2, 0, 1.8, 0))
    g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = x * 1.7
    return g
  }
  const bench = (x, z, r) => {
    const g = new THREE.Group()
    g.add(block(1.7, 0.12, 0.5, M.wood, 0, 0.42, 0), block(0.12, 0.42, 0.42, M.post, -0.68, 0, 0), block(0.12, 0.42, 0.42, M.post, 0.68, 0, 0))
    g.position.set(x, 0, z); g.rotation.y = r
    return g
  }
  scene.add(tree(10.6, -8.4, 1.1), tree(-10.8, -8.6, 1.2), tree(10.8, 8.6, 0.9), tree(10.7, -1.5), bench(9.6, 1.6, Math.PI / 2), bench(-4.6, 8.4, 0), bench(7, 8.6, 0))
  const cart = new THREE.Group()
  cart.add(block(1.7, 0.7, 1, M.yellow, 0, 0.35, 0), block(1.8, 0.08, 1.1, M.wood, 0, 1.05, 0), block(0.4, 0.36, 0.4, M.stone, -0.4, 1.13, 0), block(0.14, 0.18, 0.14, M.clay, 0.2, 1.13, 0.2), block(0.14, 0.18, 0.14, M.clay, 0.45, 1.13, -0.1))
  for (const x of [-0.6, 0.6]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 18), M.dark)
    wheel.rotation.x = Math.PI / 2; wheel.position.set(x, 0.34, 0.56); wheel.castShadow = true
    cart.add(wheel)
  }
  cart.position.set(1.2, 0, 8.7); cart.rotation.y = 0.15
  scene.add(cart)

  // poles with bunting and lanterns strung between them
  const poles = [[-11.2, -9.2], [11.2, -9.2], [11.2, 9.2], [-11.2, 9.2]]
  for (const [x, z] of poles.filter((_, i) => i !== 2)) scene.add(block(0.16, 4.6, 0.16, M.post, x, 0, z))
  const flag = new THREE.Shape([new THREE.Vector2(-0.22, 0), new THREE.Vector2(0.22, 0), new THREE.Vector2(0, -0.5)])
  const flagGeo = new THREE.ShapeGeometry(flag), bulbGeo = new THREE.SphereGeometry(0.15, 12, 10)
  const flags = []
  for (const [a, b] of [[0, 1], [3, 0]]) {
    const A = new THREE.Vector3(poles[a][0], 4.5, poles[a][1]), B = new THREE.Vector3(poles[b][0], 4.5, poles[b][1])
    const n = 22, at = (k) => { const p = A.clone().lerp(B, k); p.y -= Math.sin(k * Math.PI) * 0.9; return p }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 40 }, (_, i) => at(i / 39))), new THREE.LineBasicMaterial({ color: "#16325C" }))
    scene.add(line)
    for (let i = 1; i < n; i++) {
      const p = at(i / n)
      if (i % 4 === 0) { const s = new THREE.Mesh(bulbGeo, M.bulb); s.position.copy(p); s.position.y -= 0.14; scene.add(s); continue }
      const f = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: ["#2170D9", "#FFDB4D", "#FFFFFF"][i % 3], side: THREE.DoubleSide, roughness: 0.9 }))
      f.position.copy(p); f.rotation.y = a === 0 ? 0 : Math.PI / 2; f.castShadow = true
      f.userData.phase = i * 0.7
      flags.push(f); scene.add(f)
    }
  }

  // the two empty pitches, which light up while a cheat is being dragged in
  const pitchMeshes = [3, 4].map((i) => {
    const p = PITCHES[i]
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.8), new THREE.MeshBasicMaterial({ color: "#2170D9", transparent: true, opacity: 0.1, depthWrite: false }))
    m.rotation.set(-Math.PI / 2, 0, p.rot); m.position.set(p.x, 0.02, p.z)
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(4, 2.8)), new THREE.LineBasicMaterial({ color: "#2170D9" }))
    m.add(e); m.userData.pitch = i
    scene.add(m)
    return m
  })

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 36), new THREE.MeshBasicMaterial({ color: "#FFB800" }))
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03
  scene.add(ring)

  let time = opts.time ?? 0.5
  const setTime = (t) => {
    time = t
    const a = (t - 0.5) * 2
    sun.position.set(14 * -a + 5, 20 - Math.abs(a) * 11, 12)
    sun.color.set("#FFF6E5").lerp(new THREE.Color(a < 0 ? "#FFE08A" : "#FF9A5A"), Math.abs(a))
    sun.intensity = 2.6 - Math.abs(a) * 0.5
    hemi.intensity = 2 - Math.max(0, a) * 0.75
    M.bulb.emissiveIntensity = 0.15 + Math.max(0, a) * 2.2
  }
  setTime(time)

  // ---------- things that come and go ----------
  const bots = new Map(), stalls = new Map(), coins = []
  const coinGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.07, 18)
  const tagFor = (a) => {
    const el = document.createElement("div"); el.className = "nx-tag" + (a.id === "you" ? " you" : "")
    const say = document.createElement("div"); say.className = "nx-say"
    const name = document.createElement("button"); name.className = "nx-name"; name.type = "button"; name.textContent = a.name
    name.setAttribute("aria-label", `Follow ${a.name}`)
    name.onclick = () => onSelect(a.id)
    el.append(say, name); labels.appendChild(el)
    return { el, say, name, text: "" }
  }
  const vaultTag = document.createElement("div"); vaultTag.className = "nx-vault"; labels.appendChild(vaultTag)
  const free = (o) => o.traverse((c) => c.geometry && c.geometry !== coinGeo && c.geometry.dispose())

  const v = new THREE.Vector3()
  let w = 1, h = 1
  const place = (el, x, y, z, say) => {
    v.set(x, y, z).project(cam)
    let px = ((v.x + 1) / 2) * w, py = ((1 - v.y) / 2) * h
    if (say && say.offsetHeight) {
      const half = say.offsetWidth / 2 + 6
      px = Math.min(w - half, Math.max(half, px)); py = Math.max(say.offsetHeight + 42, py)
    }
    el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`
    return v.z
  }
  const resize = () => {
    w = Math.max(1, host.clientWidth); h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h)
    const a = w / h, s = a < 0.9 ? 0 : shift, l = a < 0.9 ? opts.liftSmall ?? lift : lift
    const span = Math.max(24, (a < 0.9 ? 33 : 35 * (1 + Math.abs(s) * 0.55)) / a)
    cam.top = span * (0.5 + l); cam.bottom = span * (-0.5 + l)
    cam.left = span * a * (-0.5 - s); cam.right = span * a * (0.5 - s)
    cam.updateProjectionMatrix()
    labels.classList.toggle("nx-small", w < 700)
    if (still) renderer.render(scene, cam)
  }
  const ro = new ResizeObserver(resize)
  ro.observe(host); resize()

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2()
  const aim = (x, y) => { const r = renderer.domElement.getBoundingClientRect(); ptr.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2); ray.setFromCamera(ptr, cam); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom }
  let down = null
  const onDown = (e) => { down = [e.clientX, e.clientY]; renderer.domElement.style.cursor = "grabbing" }
  const onUp = (e) => {
    renderer.domElement.style.cursor = "grab"
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
    aim(e.clientX, e.clientY)
    for (const [id, b] of bots) if (ray.intersectObject(b.mesh, true).length) return onSelect(id)
    onSelect(null)
  }
  let mouseX = 0
  const onMove = (e) => { const r = host.getBoundingClientRect(); mouseX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)) }
  renderer.domElement.addEventListener("pointerdown", onDown)
  renderer.domElement.addEventListener("pointerup", onUp)
  if (parallax) globalThis.addEventListener("pointermove", onMove, { passive: true })

  let cur = null, followId = null, arming = false, hot = null, seen = true, last = performance.now(), raf = 0, clock = 0, sway = 0
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = performance.now() })
  io.observe(host)
  const where = (id) => {
    if (id === "vault") return new THREE.Vector3(VAULT.x, 2, VAULT.z)
    const a = cur.agents.find((x) => x.id === id)
    return a ? new THREE.Vector3(a.x, 1.4, a.z) : null
  }
  const clear = () => {
    for (const b of bots.values()) { scene.remove(b.mesh); free(b.mesh); b.tag.el.remove() }
    for (const s of stalls.values()) { scene.remove(s.mesh); free(s.mesh) }
    for (const c of coins) scene.remove(c.m)
    bots.clear(); stalls.clear(); coins.length = 0
  }

  const draw = (secs) => {
    const m = getMarket()
    if (!m) return
    if (m !== cur) { clear(); cur = m; m.fx.length = 0 }
    const dt = m.live ? secs * m.speed : 0
    clock += dt
    sway += secs

    for (const [id, b] of bots) if (!m.agents.some((a) => a.id === id)) { scene.remove(b.mesh); free(b.mesh); b.tag.el.remove(); bots.delete(id) }
    for (const [id, s] of stalls) {
      const a = m.agents.find((x) => x.id === id)
      s.grow = Math.max(0, Math.min(1, s.grow + (a && a.open ? 1 : -1) * secs * 2.2))
      s.mesh.scale.set(1, Math.max(0.001, s.grow), 1)
      if (!a && s.grow === 0) { scene.remove(s.mesh); free(s.mesh); stalls.delete(id) }
    }
    for (const a of m.agents) {
      let b = bots.get(a.id)
      if (!b) {
        const mesh = makeBot(a.color, a.kind === "inspector" ? "inspector" : a.honest === false ? "scam" : a.kind)
        mesh.rotation.y = a.heading; scene.add(mesh)
        b = { mesh, tag: tagFor(a), phase: bots.size * 1.3 }
        bots.set(a.id, b)
      }
      if (a.kind === "seller" && a.open && !stalls.has(a.id)) {
        const mesh = makeStall(a.color, a.goods), p = PITCHES[a.pitch]
        mesh.position.set(p.x, 0, p.z); mesh.rotation.y = p.rot; scene.add(mesh)
        stalls.set(a.id, { mesh, grow: a.honest === false && !still ? 0 : 1 })
      }
      const { mesh, tag } = b, u = mesh.userData
      mesh.position.set(a.x, 0, a.z)
      const turn = Math.atan2(Math.sin(a.heading - mesh.rotation.y), Math.cos(a.heading - mesh.rotation.y))
      mesh.rotation.y += still ? turn : turn * Math.min(1, secs * 10)
      const t = clock * 9 + b.phase
      if (a.moving) {
        const s = Math.sin(t) * 0.7
        u.L.rotation.x = s; u.R.rotation.x = -s; u.aL.rotation.x = -s; u.aR.rotation.x = s
        mesh.position.y = Math.abs(Math.sin(t)) * 0.06
      } else {
        u.L.rotation.x = u.R.rotation.x = u.aL.rotation.x = 0
        u.aR.rotation.x = a.say ? -0.9 + Math.sin(clock * 8) * 0.35 : a.checking ? -1.3 + Math.sin(clock * 5) * 0.2 : 0
      }
      u.head.rotation.x = a.say ? Math.sin(clock * 10) * 0.07 : 0
      if (a.caught && !a.moving) mesh.position.x += Math.sin(clock * 40) * 0.05
      const text = a.say ? a.say.text : ""
      if (tag.text !== text) { tag.text = text; tag.say.textContent = text; tag.say.classList.toggle("on", !!text) }
      if (tag.name.textContent !== a.name) { tag.name.textContent = a.name; tag.name.setAttribute("aria-label", `Follow ${a.name}`) }
      tag.el.classList.toggle("caught", !!a.caught)
      tag.el.classList.toggle("near", a.busy === "you" || (a.kind === "inspector" && !!text))
      const depth = place(tag.el, a.x, 2.5, a.z, text && tag.say)
      tag.el.style.zIndex = (text ? 2000 : 1000) - Math.round(depth * 500)
      if (a.id === "you") ring.position.set(a.x, 0.03, a.z)
    }
    const held = `Vault holds ${m.vault}`
    if (vaultTag.textContent !== held) vaultTag.textContent = held
    place(vaultTag, VAULT.x, 2.2, VAULT.z)
    dial.rotation.z = dial2.rotation.z = clock * (m.vault ? 1.2 : 0)

    for (const f of m.fx.splice(0)) {
      const from = where(f.from), to = where(f.to)
      if (!from || !to) continue
      for (let i = 0; i < Math.min(8, Math.ceil(f.amount / 3)); i++) {
        const c = new THREE.Mesh(coinGeo, M.brass); c.castShadow = true; c.visible = false; scene.add(c)
        coins.push({ m: c, from, to, t: -i * 0.09 })
      }
    }
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i]
      c.t += dt / 0.9
      if (c.t >= 1) { scene.remove(c.m); coins.splice(i, 1); continue }
      if (c.t < 0) continue
      c.m.visible = true
      c.m.position.lerpVectors(c.from, c.to, c.t); c.m.position.y += Math.sin(c.t * Math.PI) * 2.4
      c.m.rotation.set(c.t * 9, c.t * 5, 0)
    }
    for (const f of flags) f.rotation.x = Math.sin(sway * 2 + f.userData.phase) * 0.25
    for (const p of pitchMeshes) {
      const taken = m.agents.some((a) => a.pitch === p.userData.pitch)
      p.visible = !taken
      p.material.opacity = arming ? (hot === p.userData.pitch ? 0.75 : 0.35 + Math.sin(sway * 6) * 0.1) : 0.1
      p.material.color.set(arming ? "#FFB800" : "#2170D9")
    }

    // camera: glide to whoever is being followed
    const f = followId && m.agents.find((a) => a.id === followId)
    const goal = f ? new THREE.Vector3(f.x, 1, f.z) : centre, k = Math.min(1, secs * 3)
    const move = goal.clone().sub(controls.target).multiplyScalar(k)
    controls.target.add(move); cam.position.add(move)
    const z = (f ? 2.1 : 1) * zoom
    if (Math.abs(cam.zoom - z) > 0.001) { cam.zoom += (z - cam.zoom) * k; cam.updateProjectionMatrix() }
    if (parallax && !followId) scene.rotation.y += (mouseX * 0.09 - scene.rotation.y) * k
    if (!still) controls.update()
    renderer.render(scene, cam)
  }
  // The labels are placed in world space, so the parallax turn has to apply to them as well.
  const project = v.project.bind(v)
  v.project = (c) => { if (scene.rotation.y) v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, scene.rotation.y); return project(c) }

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    if (!seen) return
    const secs = Math.max(0, Math.min((now - last) / 1000, 0.1)); last = now
    draw(secs)
  }
  if (still) { cam.lookAt(controls.target); draw(0); draw(0) } else raf = requestAnimationFrame(frame)

  return {
    setTime: (t) => { setTime(t); if (still) draw(0) },
    follow: (id) => { followId = id },
    arm: (on) => { arming = on; if (!on) hot = null },
    // Which empty pitch is under the pointer? Anywhere on the square snaps to the nearest one.
    pitchAt: (x, y) => {
      if (!aim(x, y)) return (hot = null)
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())
      if (!hit || Math.abs(hit.x) > 14 || Math.abs(hit.z) > 12) return (hot = null)
      const open = pitchMeshes.filter((p) => p.visible).map((p) => p.userData.pitch)
      hot = open.sort((a, b) => Math.hypot(PITCHES[a].x - hit.x, PITCHES[a].z - hit.z) - Math.hypot(PITCHES[b].x - hit.x, PITCHES[b].z - hit.z))[0] ?? null
      return hot
    },
    get seen() { return seen },
    destroy: () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose()
      renderer.domElement.removeEventListener("pointerdown", onDown); renderer.domElement.removeEventListener("pointerup", onUp)
      globalThis.removeEventListener("pointermove", onMove)
      clear(); scene.traverse((o) => o.geometry && o.geometry.dispose()); renderer.dispose(); renderer.domElement.remove(); labels.replaceChildren()
    },
  }
}
