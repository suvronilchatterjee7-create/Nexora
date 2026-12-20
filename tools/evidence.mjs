// Produces the numbers used on slide 4. Run: node tools/evidence.mjs
// Everything here is measured on the simulated market in src/NexoraEngine.tsx.
import { readFile } from 'node:fs/promises'

// The engine is plain JavaScript in a .tsx file (Framer needs that name), so it is loaded as text.
const source = await readFile(new URL('../src/NexoraEngine.tsx', import.meta.url), 'utf8')
const { Market, GOODS, makeLot, checkLot } = await import('data:text/javascript,' + encodeURIComponent(source))

const RUNS = 1000
let scams = 0, refunded = 0, refundedCredits = 0, lost = 0, honestChecked = 0, wronglyFailed = 0, asked = 0, agreed = 0, deals = 0, haggled = 0, drift = 0, overBudget = 0, unfinished = 0
let victims = 0, inspector = 0
for (let seed = 1; seed <= RUNS; seed++) {
  const m = new Market({ seed, budget: 200 })
  m.start()
  for (let i = 0; i < 20000 && m.phase !== 'done'; i++) {
    m.update(0.1)
    if (m.t > 5 && m.scamCount < 3) m.releaseScammer()
    if (m.total !== m.minted) drift++
  }
  if (m.phase !== 'done') unfinished++
  if (m.you.spent > 200) overBudget++
  inspector += m.inspector.wallet
  for (const d of m.deals) {
    if (d.agreed == null || !d.finished) continue
    deals++; asked += d.asked; agreed += d.agreed
    if (d.agreed < d.asked) haggled++
    const fake = new Set(d.lot.rows).size < d.lot.promised
    if (fake) {
      scams++
      if (d.result === 'Refunded') { refunded++; refundedCredits += d.agreed } else lost += d.agreed
    } else { honestChecked++; if (d.result !== 'Paid') wronglyFailed++ }
  }
}
console.log({ RUNS, scams, refunded, refundedCredits, creditsLostToScams: lost, honestChecked, wronglyFailed, deals, haggledBelowAskingPct: +(100 * haggled / deals).toFixed(1), avgDiscountPct: +(100 * (1 - agreed / asked)).toFixed(1), drift, overBudget, unfinished, avgScamPrice: +(refundedCredits / refunded).toFixed(1) })

// NeuroCart's judge reads only the first 2,000 characters of a result (verify-quality.js).
// Would an honest file and a fake one even look different to it?
const seen = (lot, row) => { const s = lot.rows.map((r) => row(Number(r.split('#')[1]))).join('\n'); return { text: s.length > 2000 ? s.slice(0, 2000) + '...' : s, chars: s.length } }
const row = (i) => `2026-12-${String(1 + (i % 28)).padStart(2, '0')},${String(i % 24).padStart(2, '0')}:00,ward-${100 + i},${(18 + (i * 7) % 15)}.${i % 10}C,${40 + (i * 11) % 55}%`
for (const g of Object.keys(GOODS)) {
  const real = makeLot(g, true), fake = makeLot(g, false)
  const a = seen(real, row), b = seen(fake, row)
  console.log(g, { promised: real.promised, fakeUnique: checkLot(fake).unique, realChars: a.chars, rowsVisible: a.text.split('\n').length, identicalToJudge: a.text === b.text, ourCheckCatchesIt: !checkLot(fake).ok })
}
