// @ts-nocheck
import { useEffect, useRef, useState } from "react"

const INK = "#0B2F63"
const two = (n) => String(n).padStart(2, "0")
// Days are kept in the user's own time zone, as 2026-12-20.
export const dayOf = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }
export const shiftDay = (day, n) => { const [y, m, d] = day.split("-").map(Number); return dayOf(new Date(y, m - 1, d + n, 12).getTime()) }
export const longDay = (day) => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) }
const shortDay = (day) => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }) }
export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0")

// What one finished deal did to the user's credits.
export function entryFor(deal, agent) {
  const buyer = deal.buyerId === "you", refunded = deal.result === "Refunded", bonus = refunded && buyer ? 15 : 0
  return {
    at: Date.now(), agent, role: buyer ? "buyer" : "seller", goods: deal.goods, other: buyer ? deal.seller : deal.buyer, asked: deal.asked, price: deal.agreed, result: deal.result,
    bonus, rows: deal.lot?.rows.length ?? 0, unique: deal.lot ? new Set(deal.lot.rows).size : 0, delta: refunded ? bonus : buyer ? -deal.agreed : deal.agreed,
    ...(deal.proof?.lock?.hash && deal.proof?.settle?.hash ? { proof: { network: deal.proof.network, explorer: deal.proof.explorer, contract: deal.proof.contract, buyer: deal.proof.buyer, seller: deal.proof.seller, lock: deal.proof.lock.hash, settle: deal.proof.settle.hash } } : {}),
  }
}
export function totals(list) {
  const t = { in: 0, out: 0, net: 0, saved: 0, returned: 0 }
  for (const e of list) {
    if (e.delta > 0) t.in += e.delta; else t.out -= e.delta
    if (e.result === "Refunded") t.returned += e.price
    else if (e.role === "buyer") t.saved += Math.max(0, e.asked - e.price)
  }
  t.net = t.in - t.out
  return t
}

const CSS = `
.bk{border:0;padding:0;width:min(760px,calc(100vw - 24px));max-height:min(860px,calc(100dvh - 24px));border-radius:14px;background:#fff;color:${INK};font:400 16px/1.45 "Hanken Grotesk",sans-serif;overflow:hidden;margin:auto}
.bk[open]{display:flex;flex-direction:column}
.bk::backdrop{background:#0B2F6399}.bk *{box-sizing:border-box}
.bk-top{background:#FFDB4D;padding:26px 32px 24px;flex:none}
.bk-row{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
.bk h2{margin:0;font:800 30px/1.1 "Bricolage Grotesque",sans-serif;letter-spacing:-.02em;overflow-wrap:anywhere}
.bk button{font:600 15px "Hanken Grotesk",sans-serif;color:${INK};cursor:pointer}
.bk-btn{border:2px solid ${INK};border-radius:8px;background:none;padding:8px 14px;transition:background .15s}.bk-btn:hover:not(:disabled){background:#ffffff8c}.bk-btn:disabled{opacity:.4;cursor:default}
.bk button:focus-visible,.bk input:focus-visible{outline:3px solid #2170D9;outline-offset:2px}
.bk-date{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:18px}
.bk-date input{font:600 15px "Hanken Grotesk",sans-serif;color:${INK};border:2px solid ${INK};border-radius:8px;background:#fff;padding:6px 10px}
.bk-net{margin:20px 0 0;font:800 46px/1.05 "Bricolage Grotesque",sans-serif;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.bk-body{padding:22px 32px 28px;overflow-y:auto}
.bk dl{display:flex;flex-wrap:wrap;gap:10px 40px;margin:0}.bk dt{font-size:15px;font-weight:600}.bk dd{margin:0;font:800 24px "Bricolage Grotesque",sans-serif;font-variant-numeric:tabular-nums}
.bk h3{margin:26px 0 10px;font:800 20px "Bricolage Grotesque",sans-serif;letter-spacing:-.01em}
.bk-week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.bk-week button{border:0;background:#F2F8FF;border-radius:8px;padding:8px 2px;display:flex;flex-direction:column;align-items:center;font-size:13px;font-variant-numeric:tabular-nums}
.bk-week button:hover{background:#E3F3FF}.bk-week button[aria-pressed=true]{background:#FFDB4D}
.bk-bar{position:relative;width:100%;height:96px;margin:4px 0}.bk-bar::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:1px solid ${INK}}
.bk-bar i{position:absolute;left:28%;right:28%;border-radius:2px}
.bk table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.bk th{text-align:left;font-size:14px;font-weight:600;padding:6px 10px 6px 0;border-bottom:2px solid ${INK}}.bk td{padding:10px 10px 10px 0;border-bottom:1px solid #D3E3F3;vertical-align:top}.bk .n{text-align:right;padding-right:0;white-space:nowrap}.bk td.n{font-weight:700}
.bk .bk-text{border:0;background:none;padding:0;text-decoration:underline;text-underline-offset:4px}
.bk-msg{margin:12px 0 0;font-weight:600}
@media (max-width:600px){.bk-top{padding:20px 18px}.bk-body{padding:18px}.bk-net{font-size:36px}.bk h2{font-size:25px}.bk-bar{height:70px}.bk-week button{font-size:11px}}
`

// Deleting an account asks for the password, because it can't be undone.
function Erase({ onErase }) {
  const [open, setOpen] = useState(false), [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false)
  if (!open) return <p style={{ margin: "34px 0 0" }}><button type="button" className="bk-text" onClick={() => setOpen(true)}>Delete my account</button></p>
  return (
    <form style={{ margin: "34px 0 0" }} onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await onErase(password); if (r) { setError(r); setBusy(false) } }}>
      <p style={{ margin: "0 0 10px", fontWeight: 600 }}>This deletes your account and every saved deal for good. Enter your password to confirm.</p>
      <div className="bk-date" style={{ margin: 0 }}><input type="password" aria-label="Your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /><button className="bk-btn" disabled={busy || !password}>Delete for good</button><button type="button" className="bk-btn" onClick={() => { setOpen(false); setError(""); setPassword("") }}>Keep my account</button></div>
      {error && <p role="alert" style={{ margin: "10px 0 0", fontWeight: 600, color: "#B3261E" }}>{error}</p>}
    </form>
  )
}

/** The user's bank: what each day's deals did to their credits. */
export default function BankPanel({ user, entries, onClose, onExport, onErase }) {
  const ref = useRef(null), today = dayOf()
  const [day, setDay] = useState(today), [msg, setMsg] = useState("")
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  const on = (d) => entries.filter((e) => dayOf(e.at) === d)
  const list = on(day), t = totals(list), all = totals(entries)
  // The week shown ends today, or on the chosen day when that is further back.
  const end = day >= shiftDay(today, -6) ? today : day, week = Array.from({ length: 7 }, (_, i) => { const d = shiftDay(end, i - 6); return { d, net: totals(on(d)).net } }), top = Math.max(1, ...week.map((w) => Math.abs(w.net)))
  const go = (d) => { if (d && d <= today) { setDay(d); setMsg("") } }
  const when = day === today ? "today" : `on ${longDay(day)}`
  return (
    <dialog ref={ref} className="bk" aria-labelledby="bk-h" onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <style>{CSS}</style>
      <div className="bk-top">
        <div className="bk-row"><h2 id="bk-h">{user}’s bank</h2><button type="button" className="bk-btn" onClick={onClose}>Close</button></div>
        <div className="bk-date">
          <button type="button" className="bk-btn" onClick={() => go(shiftDay(day, -1))}>Previous day</button>
          <input type="date" aria-label="Day to show" max={today} value={day} onChange={(e) => go(e.target.value)} />
          <button type="button" className="bk-btn" disabled={day >= today} onClick={() => go(shiftDay(day, 1))}>Next day</button>
        </div>
        <p className="bk-net" role="status">{!list.length ? `No deals ${when}` : t.net > 0 ? `Gained ${t.net} credits` : t.net < 0 ? `Lost ${-t.net} credits` : "Broke even"}</p>
      </div>
      <div className="bk-body">
        <dl>
          <div><dt>Money in</dt><dd>{t.in}</dd></div><div><dt>Money out</dt><dd>{t.out}</dd></div>
          {t.saved > 0 && <div><dt>Saved by haggling</dt><dd>{t.saved}</dd></div>}{t.returned > 0 && <div><dt>Refunded by the vault</dt><dd>{t.returned}</dd></div>}
          <div><dt>All days together</dt><dd>{signed(all.net)}</dd></div>
        </dl>
        {t.out > 0 && <p style={{ margin: "12px 0 0" }}>Credits spent on goods count as money out, even though you keep the goods.</p>}
        <h3>Gain or loss each day</h3>
        <div className="bk-week">{week.map((w) => (
          <button type="button" key={w.d} aria-pressed={w.d === day} aria-label={`${longDay(w.d)}, ${signed(w.net)} credits`} onClick={() => go(w.d)}>
            <b>{signed(w.net)}</b><span className="bk-bar">{w.net !== 0 && <i style={{ [w.net > 0 ? "bottom" : "top"]: "50%", height: `${Math.max(4, (Math.abs(w.net) / top) * 48)}%`, background: w.net > 0 ? "#2170D9" : INK }} />}</span>{shortDay(w.d)}
          </button>
        ))}</div>
        {list.length > 0 && <>
          <h3>Deals {when}</h3>
          <table><thead><tr><th>Time</th><th>Deal</th><th className="n">Credits</th></tr></thead><tbody>{list.slice().reverse().map((e, i) => (
            <tr key={i}><td>{new Date(e.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</td><td>{e.agent} {e.result === "Refunded" ? `was refunded ${e.price} after ${e.other} sold fake ${e.goods.toLowerCase()}` : e.role === "buyer" ? `bought ${e.goods.toLowerCase()} from ${e.other}` : `sold ${e.goods.toLowerCase()} to ${e.other}`}</td><td className="n">{signed(e.delta)}</td></tr>
          ))}</tbody></table>
          <button type="button" className="bk-btn" style={{ marginTop: 22 }} onClick={async () => setMsg(await onExport(day))}>Export this day’s report</button>
          <p className="bk-msg" role="status">{msg}</p>
        </>}
        {onErase && <Erase onErase={onErase} />}
      </div>
    </dialog>
  )
}
