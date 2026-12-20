// @ts-nocheck
import { useEffect, useReducer, useRef, useState } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"
import { Market, mountMarket, loadThree, skyAt, LABEL_CSS, GOODS, STYLES, nameProblem } from "./NexoraEngine.tsx"
import { CheatIcon } from "./LiveMarket.tsx"
import WalletPanel, { Proof } from "./WalletPanel.tsx"
import BankPanel, { dayOf, entryFor } from "./BankPanel.tsx"

const INK = "#0B2F63"
const START = { agentName: "Arya", role: "buyer", budget: 100, maxPay: 30, lots: 0, want: "Any goods", style: "Balanced", goods: "Weather rows", target: 100, stock: 8, ask: 26, floor: 20 }

const CSS = `${LABEL_CSS}
.nx{container-type:size;position:relative;width:100%;height:100%;overflow:hidden;color:${INK};font:400 16px/1.45 "Hanken Grotesk",sans-serif}
.nx *{box-sizing:border-box}:where(.nx button,.nx input,.nx select){font:inherit;color:inherit}
.nx h1,.nx h2,.nx .big{font-family:"Bricolage Grotesque",sans-serif;font-weight:800;letter-spacing:-.02em;line-height:1.08;margin:0}
.nx-top{position:absolute;z-index:6;left:32px;right:32px;top:22px;display:flex;align-items:center;gap:24px;pointer-events:none}.nx-top>*{pointer-events:auto}
.nx-logo{font:800 28px "Bricolage Grotesque",sans-serif;letter-spacing:-.02em;color:${INK};text-decoration:none}
.nx-seg{display:flex;border-radius:10px;overflow:hidden;background:#fff}
.nx-seg button{all:unset;box-sizing:border-box;cursor:pointer;padding:9px 16px;font-weight:600;font-size:15px;text-align:center;transition:background .15s}
.nx-seg button:hover{background:#FFF1B8}.nx-seg button[aria-pressed=true]{background:${INK};color:#fff}.nx-seg button:focus-visible{outline:3px solid #2170D9;outline-offset:-3px}.nx-seg button:disabled{cursor:default;opacity:.55}
.nx-follow{margin-left:auto;display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end;font-size:15px;font-weight:600;background:#fff;border-radius:10px;padding:4px}
.nx-follow button{all:unset;cursor:pointer;display:flex;align-items:center;gap:7px;padding:7px 10px;border-radius:8px}.nx-follow button:hover{background:#E3F3FF}.nx-follow button[aria-pressed=true]{background:#FFDB4D}.nx-follow button:focus-visible{outline:3px solid #2170D9}
.nx-follow i{width:12px;height:12px;border-radius:3px;border:1.5px solid ${INK}}
.nx-slip{position:absolute;z-index:5;left:32px;top:88px;width:356px;max-height:calc(100% - 112px);display:flex;flex-direction:column;filter:drop-shadow(0 2px 0 #0B2F6324)}
.nx-paper{background:#fff;padding:24px 26px 14px;overflow-y:auto;scrollbar-width:thin;border-radius:4px 4px 0 0}
.nx-edge{height:12px;flex:none;background:linear-gradient(135deg,#fff 50%,transparent 50%) 0 0/16px 12px repeat-x,linear-gradient(225deg,#fff 50%,transparent 50%) 0 0/16px 12px repeat-x}
.nx-agent{width:100%;border:0;border-bottom:2px dashed #A9C6E2;background:none;padding:0 0 4px;font:800 34px "Bricolage Grotesque",sans-serif!important;letter-spacing:-.02em}.nx-agent:focus{outline:0;border-bottom:2px solid #2170D9}
.nx-f{display:block;margin-top:18px;font-weight:600;font-size:15px}.nx-f>span{display:flex;justify-content:space-between;align-items:baseline}.nx-f output{font:800 22px "Bricolage Grotesque",sans-serif;font-variant-numeric:tabular-nums}
.nx-f input[type=range]{width:100%;margin:6px 0 0;accent-color:#2170D9;cursor:pointer;display:block}
.nx-f select{width:100%;margin-top:6px;padding:10px 12px;border:2px solid ${INK};border-radius:8px;background:#fff;cursor:pointer}
.nx-f .nx-seg{margin-top:6px;background:#E8F3FE}.nx-f .nx-seg button{flex:1;padding:9px 6px}
.nx-go{all:unset;box-sizing:border-box;cursor:pointer;display:block;width:100%;margin:24px 0 10px;padding:16px;border-radius:10px;background:#FFDB4D;text-align:center;font-weight:700;font-size:18px;transition:background .15s,transform .12s}.nx-go:disabled{opacity:.5;cursor:default}.nx-go:hover{background:#FFC92E}.nx-go:active{transform:translateY(2px)}.nx-go:focus-visible{outline:3px solid #2170D9;outline-offset:2px}
.nx-count{margin:14px 0 0;font-weight:600}.nx-count b{font:800 40px "Bricolage Grotesque",sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.nx-bar{height:10px;border-radius:5px;background:#DCEBFA;overflow:hidden;margin-top:6px}.nx-bar i{display:block;height:100%;background:#2170D9;transition:width .5s}
.nx-lines{list-style:none;margin:18px 0 6px;padding:0;border-top:2px dashed #A9C6E2}
.nx-lines li{display:grid;grid-template-columns:1fr 64px 34px;gap:2px 12px;align-items:center;padding:11px 0;border-bottom:2px dashed #DCEBFA;animation:nx-print .4s ease-out}
@keyframes nx-print{from{transform:translateY(-14px);opacity:0}}
.nx-lines b{font-weight:600}.nx-lines small{grid-column:1/2;font-size:14px;color:#3F5C82}.nx-lines em{font:800 20px "Bricolage Grotesque",sans-serif;font-variant-numeric:tabular-nums;text-align:right}
.nx-lines .nx-proof{grid-column:1/4;display:flex;flex-wrap:wrap;gap:2px 16px}.nx-proof a{color:#1A5FBC;font-weight:600;text-underline-offset:3px}
.nx-stamp{grid-column:2/4;font-size:14px;font-weight:700;text-align:right}.nx-stamp.ok{color:#1A5FBC}.nx-stamp.bad{color:#C9302A}
.nx-act{display:flex;gap:8px;margin:14px 0 8px}.nx-act button{all:unset;box-sizing:border-box;flex:1;cursor:pointer;padding:11px 6px;border-radius:8px;box-shadow:inset 0 0 0 2px ${INK};text-align:center;font-weight:600;font-size:15px}.nx-act button:hover{background:#E3F3FF}.nx-act button:disabled{opacity:.5;cursor:default}.nx-act button:focus-visible{outline:3px solid #2170D9;outline-offset:2px}
.nx-heard{position:absolute;z-index:4;left:420px;bottom:34px;max-width:min(520px,calc(100% - 1020px));font:600 22px/1.3 "Bricolage Grotesque",sans-serif;margin:0}.nx-heard span{display:block;font:600 15px "Hanken Grotesk",sans-serif;margin-bottom:2px}
.nx-dock{position:absolute;z-index:5;right:32px;bottom:26px;display:flex;align-items:center;gap:22px;padding:10px 20px 10px 12px;border-radius:14px;background:#fff;font-weight:600;font-size:15px}
.nx-dock button{all:unset;cursor:grab;touch-action:none;display:flex;align-items:center;gap:10px;padding:6px 12px 6px 6px;border-radius:9px}.nx-dock button:hover{background:#FFE9E6}.nx-dock button:focus-visible{outline:3px solid #2170D9}.nx-dock button[aria-disabled=true]{cursor:default;background:#F2F8FF}
.nx-dock label{display:flex;align-items:center;gap:10px}.nx-dock input{width:110px;accent-color:#2170D9;cursor:pointer}
.nx-ghost{position:fixed;z-index:9999;pointer-events:none;transform:translate(-50%,-70%) rotate(-6deg)}
.nx-sell{position:absolute;inset:88px 48px 24px 440px;overflow-y:auto}.nx-sell h1{font-size:clamp(30px,3.6cqw,52px);max-width:17em;text-wrap:balance}
.nx-sell h2{font-size:24px;margin:40px 0 6px}.nx-key{display:flex;flex-wrap:wrap;gap:6px 24px;font-size:15px;margin:0 0 8px}.nx-key i{display:inline-block;width:22px;height:5px;border-radius:3px;margin-right:8px;vertical-align:middle}
.nx-chart{width:100%;display:block}.nx-chart text{font:600 14px "Hanken Grotesk",sans-serif;fill:${INK}}
.nx-sell table{width:100%;border-collapse:collapse;margin-top:12px;font-variant-numeric:tabular-nums}.nx-sell th{font-size:15px;font-weight:600;text-align:left;padding:8px 12px 8px 0;border-bottom:2px solid ${INK}}.nx-sell td{padding:12px 12px 12px 0;border-bottom:1px solid #BAD3EC}.nx-sell .n{text-align:right;padding-right:34px}
.nx-watch{all:unset;box-sizing:border-box;pointer-events:auto;cursor:pointer;padding:10px 18px;border-radius:10px;background:#FFDB4D;font-weight:700;font-size:15px;white-space:nowrap;transition:background .15s}.nx-watch:hover{background:#FFC92E}.nx-watch:focus-visible{outline:3px solid #2170D9;outline-offset:2px}
.nx-do{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:22px}.nx-tool{all:unset;box-sizing:border-box;cursor:pointer;padding:10px 12px;border-radius:8px;box-shadow:inset 0 0 0 2px ${INK};background:#fff;font-weight:600;font-size:15px;text-align:center;white-space:nowrap;transition:background .15s}.nx-tool:hover{background:#E3F3FF}.nx-tool:focus-visible{outline:3px solid #2170D9;outline-offset:2px}.nx-do .nx-tool{padding:15px 22px;font-size:18px}
.nx-foot{flex:none;display:flex;flex-wrap:wrap;gap:8px;background:#fff;padding:10px 26px 12px;border-top:2px dashed #A9C6E2}.nx-foot .nx-tool{flex:1}.nx-msg{flex-basis:100%;margin:2px 0 0;font-size:14px;font-weight:600}
.nx-sell .nx-watch{padding:15px 26px;font-size:18px}
@container (max-width:1260px){.nx.watch .nx-follow{display:none}}
.nx-think{margin:8px 0 0;font-size:14px;font-weight:400;line-height:1.4;color:#3F5C82}.nx-think button{all:unset;cursor:pointer;margin-left:8px;color:#1A5FBC;font-weight:600;text-decoration:underline;text-underline-offset:3px}.nx-think button:focus-visible{outline:3px solid #2170D9}
.nx-out{all:unset;pointer-events:auto;cursor:pointer;font-weight:600;font-size:15px;padding:8px 4px;white-space:nowrap}.nx-out:hover{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:5px}.nx-out:focus-visible{outline:3px solid #2170D9}
@container (max-width:1040px){.nx-follow{display:none}}
@container (max-width:1240px){.nx-heard{display:none}}
@container (max-width:860px){
 .nx-top{left:16px;right:16px;top:12px;gap:12px;flex-wrap:wrap}.nx-follow{display:none}
 .nx-stage{bottom:46%!important}.nx-slip{left:12px;right:12px;width:auto;top:56%;max-height:43%}
 .nx-heard{display:none}.nx-dock{right:12px;left:12px;bottom:calc(44% + 6px);top:auto;justify-content:space-between;padding:4px 12px 4px 6px;gap:8px;font-size:14px}.nx-dock input{width:70px}
 .nx-sell{inset:70px 16px 46% 16px}
}
`

// Two lines closing in on each other: the buyer's offers and the seller's prices.
function Spark({ d }) {
  const s = d.steps.length > 1 ? d.steps : [...d.steps, ...d.steps]
  if (!s.length) return <span />
  const lo = Math.min(...s.map((x) => x[0])) - 1, hi = Math.max(...s.map((x) => x[1])) + 1
  const line = (k) => s.map((x, i) => `${(i / (s.length - 1)) * 58 + 3},${25 - ((x[k] - lo) / (hi - lo)) * 22}`).join(" ")
  return <svg width="64" height="28" role="img" aria-label={`Offers went from ${s[0][0]} and ${s[0][1]} to ${d.agreed ?? "no deal"}`}><polyline points={line(1)} fill="none" stroke={INK} strokeWidth="2.500" /><polyline points={line(0)} fill="none" stroke="#2F8BF0" strokeWidth="2.500" /></svg>
}

const stamp = (d) => (d.result === "Paid" ? ["Paid", "ok"] : d.result === "Refunded" ? ["Refunded", "bad"] : d.result === "In escrow" ? [d.check === "Checking" ? "Being checked" : "In the vault", ""] : [d.result, ""])
const Seg = ({ label, options, value, onChange, disabled }) => <div className="nx-seg" role="group" aria-label={label}>{options.map(([v, t]) => <button type="button" key={v} aria-pressed={value === v} disabled={disabled} onClick={() => onChange(v)}>{t}</button>)}</div>
const Slide = ({ label, o, set, k, min, max, step = 1, show = (v) => v }) => <label className="nx-f"><span>{label}<output>{show(o[k])}</output></span><input type="range" min={min} max={max} step={step} value={o[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} /></label>

// Who does the haggling: the AI model on this laptop, or the written rules.
function Thinking({ mode, brain, onMode }) {
  const s = brain?.status
  return (
    <div className="nx-f">Who does the haggling<Seg label="Who does the haggling" options={[["ai", "AI model"], ["rules", "Written rules"]]} value={mode} onChange={onMode} />
      {mode === "ai" && <p className="nx-think" role="status">{s === "ready" ? `Every agent is ready to haggle with ${brain.model}.`
        : s === "loading" ? `Loading ${brain.model}, which can take a minute. Agents follow written rules until then.`
        : s === "offline" ? "Ollama is not running, so agents will follow written rules." : s === "no-model" ? "Ollama has no suitable model, so agents will follow written rules." : "Looking for the AI model on this laptop."}
        {(s === "offline" || s === "no-model") && <button type="button" onClick={() => brain.check()}>Look again</button>}</p>}
    </div>
  )
}

function Slip({ m, o, set, start, again, refresh, tools, thinking }) {
  const y = m.you, buy = m.role === "buyer", ready = m.phase === "ready", done = m.phase === "done"
  const mine = m.deals.filter((d) => (buy ? d.buyerId : d.sellerId) === "you").slice().reverse()
  const now = buy ? y.spent : y.earned, goal = buy ? y.orders.budget : y.goal
  const moves = mine.reduce((n, d) => n + (d.ai?.mine ?? 0), 0), model = mine.find((d) => d.ai)?.ai.model
  const act = (f) => () => { f(); refresh() }
  return (
    <section className="nx-slip" aria-label={buy ? "Your agent’s orders and receipt" : "Your stall’s orders and receipt"}>
      <div className="nx-paper">
        {ready ? <input className="nx-agent" aria-label="Your agent’s name" maxLength={12} value={o.agentName} onChange={(e) => set({ agentName: e.target.value })} /> : <h1 style={{ fontSize: 34 }}>{y.name}</h1>}
        {ready && buy && <>
          <Slide label="Total to spend" k="budget" min={20} max={500} step={5} {...{ o, set }} />
          <Slide label="Most to pay per deal" k="maxPay" min={10} max={60} {...{ o, set }} />
          <Slide label="Lots to buy" k="lots" min={0} max={20} show={(v) => v || "Any number"} {...{ o, set }} />
          <label className="nx-f">Shopping for<select value={o.want} onChange={(e) => set({ want: e.target.value })}>{["Any goods", ...Object.keys(GOODS)].map((g) => <option key={g}>{g}</option>)}</select></label>
          <div className="nx-f">Haggling style<Seg label="Haggling style" options={Object.keys(STYLES).map((s) => [s, s])} value={o.style} onChange={(style) => set({ style })} /></div>
        </>}
        {ready && !buy && <>
          <label className="nx-f">Selling<select value={o.goods} onChange={(e) => set({ goods: e.target.value, ask: GOODS[e.target.value].ask, floor: GOODS[e.target.value].floor })}>{Object.keys(GOODS).map((g) => <option key={g}>{g}</option>)}</select></label>
          <Slide label="Total to earn" k="target" min={20} max={500} step={5} {...{ o, set }} />
          <Slide label="Lots to sell" k="stock" min={1} max={40} {...{ o, set }} />
          <Slide label="Asking price" k="ask" min={5} max={60} {...{ o, set }} />
          <Slide label="Lowest you’ll take" k="floor" min={1} max={o.ask} {...{ o, set }} />
        </>}
        {ready && thinking && <Thinking {...thinking} />}
        {ready && nameProblem(o.agentName) && <p role="alert" style={{ margin: "18px 0 0", fontWeight: 600, color: "#C9302A" }}>{nameProblem(o.agentName)}</p>}
        {ready && <button type="button" className="nx-go" disabled={!!nameProblem(o.agentName)} onClick={start}>{buy ? `Send ${y.name} shopping` : `Open ${y.name}’s stall`}</button>}
        {!ready && <>
          <p className="nx-count"><b>{now}</b> of {goal} credits {buy ? "spent" : "earned"}</p>
          <div className="nx-bar"><i style={{ width: `${Math.min(100, (now / goal) * 100)}%` }} /></div>
          {done ? <p role="status" style={{ margin: "16px 0 0" }}><b style={{ display: "block", font: '800 22px "Bricolage Grotesque",sans-serif' }}>{m.ending.title}</b>{m.ending.text}{buy && y.refunds > 0 && ` Checks saved you ${y.saved} credits, and the cheat’s deposit added ${y.compensation}.`}</p> : <p style={{ margin: "12px 0 0" }}>{m.paused ? "The market is paused." : y.status}</p>}
          {done ? <button type="button" className="nx-go" onClick={again}>Write new orders</button> : (
            <div className="nx-act">
              <button type="button" onClick={act(() => { m.paused = !m.paused })}>{m.paused ? "Resume" : "Pause"}</button>
              <button type="button" onClick={act(() => { m.speed = m.speed === 4 ? 1 : m.speed * 2 })}>Speed {m.speed}×</button>
              <button type="button" disabled={m.stopping || !!m.ending} onClick={act(() => m.stop())}>{m.stopping ? "Finishing" : "End run"}</button>
            </div>
          )}
          {moves > 0 && <p className="nx-think">{model} decided {moves} of {y.name}’s bargaining moves.</p>}
          {mine.length > 0 && <ul className="nx-lines">{mine.map((d) => { const [t, c] = stamp(d); return <li key={d.id}><b>{d.goods}</b><Spark d={d} /><em>{d.agreed ?? ""}</em><small>{buy ? `from ${d.seller}` : `to ${d.buyer}`}, asked {d.asked}</small><span className={`nx-stamp ${c}`}>{t}</span>{(d.proof?.lock?.hash || d.proof?.settle?.hash) && <small className="nx-proof">{d.proof.lock?.hash && <Proof explorer={d.proof.explorer} hash={d.proof.lock.hash}>Payment</Proof>}{d.proof.settle?.hash && <Proof explorer={d.proof.explorer} hash={d.proof.settle.hash}>{d.result === "Refunded" ? "Refund" : "Release"}</Proof>}</small>}</li> })}</ul>}
        </>}
      </div>
      {tools && <div className="nx-foot">{tools}</div>}
      <div className="nx-edge" />
    </section>
  )
}

function SellerView({ m, onWatch, tools }) {
  const y = m.you, deals = m.deals.filter((d) => d.sellerId === "you"), box = useRef(null), [w, setW] = useState(900)
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(Math.max(300, e.contentRect.width))); ro.observe(box.current); return () => ro.disconnect() }, [])
  const H = 300, lo = Math.min(y.floor, ...deals.slice(-10).flatMap((d) => d.steps.map((s) => s[0]))) - 3, hi = Math.max(32, y.ask + 4), Y = (v) => H - 26 - ((v - lo) / (hi - lo)) * (H - 46), slots = Math.max(5, Math.min(10, deals.length)), show = deals.slice(-slots), sw = (w - 46) / slots
  const line = m.phase === "ready" ? `${y.name} will ask for ${y.ask} and never take less than ${y.floor}.`
    : y.sales ? `${y.name} has sold ${y.sales} ${y.sales === 1 ? "lot" : "lots"} for ${y.earned} credits, and ${y.stock} ${y.stock === 1 ? "is" : "are"} left.` : `${y.name}’s stall is open and waiting for a first sale.`
  return (
    <div className="nx-sell">
      <h1>{line}</h1>
      <p style={{ margin: "14px 0 0", fontSize: 18 }}>The {y.deposit} credit deposit is safe while the goods are honest. Reputation stands at {y.rep} out of 100.</p>
      <div className="nx-do"><button type="button" className="nx-watch" onClick={onWatch}>Watch the 3D market live</button>{tools}</div>
      <h2>How each buyer bargained</h2>
      <p className="nx-key"><span><i style={{ background: "#2F8BF0" }} />What they offered</span><span><i style={{ background: INK }} />What you asked</span><span><i style={{ background: "#FFC02E", width: 12, height: 12, borderRadius: 6 }} />Where you met</span></p>
      <div ref={box}>
        <svg className="nx-chart" width={w} height={H} role="img" aria-label="Offers and asking prices for each buyer">
          <rect x="40" y={Y(y.ask)} width={w - 46} height={Math.max(0, Y(y.floor) - Y(y.ask))} fill="#E3F3FF" />
          {[[y.ask, "Ask"], [y.floor, "Least"]].map(([v, t]) => <g key={t}><line x1="40" x2={w - 6} y1={Y(v)} y2={Y(v)} stroke={INK} strokeDasharray="3 5" /><text x="0" y={Y(v) + 5}>{v}</text></g>)}
          {show.map((d, i) => {
            const s = d.steps, x = (k) => 40 + i * sw + 14 + (s.length > 1 ? k / (s.length - 1) : 0) * (sw - 38), pts = (c) => s.map((q, k) => `${x(k)},${Y(q[c])}`).join(" ")
            return (
              <g key={d.id}>
                <polyline points={pts(1)} fill="none" stroke={INK} strokeWidth="4" strokeLinejoin="round" /><polyline points={pts(0)} fill="none" stroke="#2F8BF0" strokeWidth="4" strokeLinejoin="round" />
                {d.agreed != null && <><circle cx={x(s.length - 1) + 6} cy={Y(d.agreed)} r="9" fill="#FFC02E" stroke={INK} strokeWidth="2.500" /><text x={x(s.length - 1) + 6} y={Y(d.agreed) - 16} textAnchor="middle">{d.agreed}</text></>}
                <text x={40 + i * sw + 14} y={H - 4}>{d.buyer}</text>
              </g>
            )
          })}
          {!deals.length && <text x="60" y={Y((y.ask + y.floor) / 2) + 5}>Offers will be drawn inside this band.</text>}
        </svg>
      </div>
      {deals.length > 0 && <table><thead><tr><th>Buyer</th><th className="n">Opened at</th><th className="n">Agreed</th><th>Check</th><th>Result</th></tr></thead><tbody>{deals.slice(-8).reverse().map((d) => <tr key={d.id}><td>{d.buyer}</td><td className="n">{d.offered}</td><td className="n">{d.agreed ?? (d.finished ? "No deal" : "Not yet")}</td><td>{d.check}</td><td>{stamp(d)[0]}</td></tr>)}</tbody></table>}
    </div>
  )
}

function Stage({ m, refresh, still }) {
  const host = useRef(null), labels = useRef(null), api = useRef(null), live = useRef(m)
  live.current = m
  const [time, setTime] = useState(0.5), [follow, setFollow] = useState(null), [ghost, setGhost] = useState(null), [failed, setFailed] = useState(false)
  useEffect(() => {
    let gone = false
    loadThree().then((lib) => { if (!gone) api.current = mountMarket(lib, host.current, labels.current, () => live.current, { shift: 0.13, lift: 0.045, zoom: 0.94, liftSmall: 0.03, still, onSelect: (id) => setFollow((f) => (f === id ? null : id)) }) }).catch((e) => { console.error(e); setFailed(true) })
    return () => { gone = true; api.current?.destroy(); api.current = null }
  }, [still])
  useEffect(() => { api.current?.setTime(time) }, [time])
  useEffect(() => { api.current?.follow(follow) }, [follow])
  const can = m.phase === "running" && !m.ending && !m.scammer && m.t >= m.scamReadyAt
  const drop = (p) => { m.releaseScammer(p); setFollow(null); refresh() }
  const grab = (e) => {
    if (!can || !api.current) return
    e.preventDefault()
    const x0 = e.clientX, y0 = e.clientY
    api.current.arm(true); setGhost([x0, y0])
    const move = (ev) => { setGhost([ev.clientX, ev.clientY]); api.current?.pitchAt(ev.clientX, ev.clientY) }
    const up = (ev) => {
      globalThis.removeEventListener("pointermove", move); globalThis.removeEventListener("pointerup", up)
      const p = Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8 ? api.current?.pitchAt(ev.clientX, ev.clientY) : 4
      api.current?.arm(false); setGhost(null)
      if (p != null) drop(p)
    }
    globalThis.addEventListener("pointermove", move); globalThis.addEventListener("pointerup", up)
  }
  const heard = m.phase === "running" ? m.log.filter((l) => l.id === "you" || l.partner === "you" || l.kind === "bad").at(-1) : null
  const who = m.agents.find((a) => a.id === follow)
  return <>
    <div className="nx-stage" style={{ position: "absolute", inset: 0, isolation: "isolate", background: skyAt(time), transition: "background .3s" }}>
      <div ref={host} style={{ position: "absolute", inset: 0 }} role="img" aria-label="The 3D market. Your receipt lists the same deals as text." />
      <div ref={labels} className="nx-labels" />
      {failed && <p style={{ position: "absolute", left: 440, top: "45%" }}>The 3D market needs WebGL, and this browser could not start it. Your receipt still works.</p>}
    </div>
    <div className="nx-top" style={{ left: "auto", zIndex: 5 }}>
      <div className="nx-follow" role="group" aria-label="Follow an agent">{m.agents.map((a) => <button type="button" key={a.id} aria-pressed={follow === a.id} onClick={() => setFollow(follow === a.id ? null : a.id)}><i style={{ background: a.color }} />{a.name}</button>)}</div>
    </div>
    <p className="nx-heard">{who ? <><span>Following {who.name}</span>{who.status}, with {who.wallet} credits in hand.</> : heard ? <><span>{heard.who}</span>{heard.text}</> : null}</p>
    <div className="nx-dock">
      <button type="button" aria-disabled={!can} onPointerDown={grab} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && can) { e.preventDefault(); drop(4) } }}><CheatIcon /><span>{m.scammer ? `${m.scammer.name} is trading now` : m.phase === "ready" ? "Start first, then add a cheat" : "Drag this cheat into the market"}</span></button>
      <label>Time of day<input type="range" min="0" max="1" step="0.01" value={time} onChange={(e) => setTime(Number(e.target.value))} /></label>
    </div>
    {ghost && <div className="nx-ghost" style={{ left: ghost[0], top: ghost[1] }}><CheatIcon size={72} /></div>}
  </>
}

/**
 * The Nexora market. Buyers get the live 3D square; sellers get a plain dashboard.
 *
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any
 */
export default function NexoraApp(props) {
  const still = RenderTarget.current() === RenderTarget.canvas || RenderTarget.current() === RenderTarget.export
  const make = (o) => new Market({ ...o, agentName: o.agentName.trim() || "Arya", lots: o.lots || null, floor: Math.min(o.floor, o.ask), ...(still ? { seed: 12 } : {}) })
  const [o, setO] = useState({ ...START, role: props.startAs || "buyer", agentName: props.agentName || START.agentName })
  const [m, setM] = useState(() => {
    const x = make(o)
    if (still && props.preview === "running") { x.start(); for (let i = 0; i < 620; i++) { if (i === 200) x.releaseScammer(4); x.update(0.1) } }
    return x
  })
  const [watch, setWatch] = useState(false) // a seller can swap the dashboard for the live 3D square
  const square = m.role === "buyer" || watch
  const [, refresh] = useReducer((n) => n + 1, 0)
  useEffect(() => {
    if (still) return
    let last = performance.now()
    const a = setInterval(() => { const now = performance.now(); m.update((now - last) / 1000); last = now; collect(); link() }, 33), b = setInterval(refresh, 180)
    return () => { clearInterval(a); clearInterval(b); collect(); chainRef.current?.finish() }
  }, [m, still])
  // Put every finished deal in the bank once.
  const bank = useRef(null), banked = useRef(new WeakSet())
  bank.current = props.onDeal
  const collect = () => { for (const d of m.deals) if (d.finished && d.agreed != null && !banked.current.has(d) && (d.buyerId === "you" || d.sellerId === "you")) { banked.current.add(d); bank.current?.(entryFor(d, m.you.name)) } }
  const [open, setOpen] = useState(false), [purse, setPurse] = useState(false), [msg, setMsg] = useState("")
  useEffect(() => { setMsg("") }, [props.entries?.length, m]) // an old export message is wrong once another deal is in
  const tools = props.onDeal && <>
    <button type="button" className="nx-tool" onClick={() => { setMsg(""); setOpen(true) }}>My bank</button>
    <button type="button" className="nx-tool" onClick={async () => setMsg(await props.onExport(dayOf()))}>Export report</button>
    {props.wallets && <button type="button" className="nx-tool" onClick={() => { setMsg(""); setPurse(true) }}>Agent wallets</button>}
    {msg && <p className="nx-msg" role="status">{msg}</p>}
  </>
  // Once the wallets are ready, every new payment in this market goes through the contract.
  const chainRef = useRef(null), ended = useRef(null)
  chainRef.current = props.wallets?.chain || null
  const brainRef = useRef(null)
  brainRef.current = props.thinking?.brain || null
  const link = () => {
    const c = chainRef.current
    m.chain = c?.ready ? c : null
    m.brain = brainRef.current?.ready ? brainRef.current : null
    c?.you(m.you)
    if (m.phase === "done" && ended.current !== m) { ended.current = m; c?.finish() }
  }
  const set = (patch) => { const next = { ...o, ...patch }; setO(next); if (patch.agentName !== undefined && !nameProblem(next.agentName)) props.onChange?.({ agentName: next.agentName.trim() }); if (m.phase === "ready") setM(make(next)) }
  const start = () => { m.start(); refresh() }
  const again = () => setM(make(o))
  const switchRole = (role) => { const next = { ...o, role }; setO(next); props.onChange?.({ role }); setM(make(next)) }
  return (
    <div className={watch && m.role === "seller" ? "nx watch" : "nx"} style={{ background: "#EAF5FF", ...props.style }}>
      <style>{CSS}</style>
      {square ? <Stage m={m} refresh={refresh} still={still} /> : <SellerView m={m} onWatch={() => setWatch(true)} tools={tools} />}
      <div className="nx-top" style={{ right: "auto" }}>
        <a className="nx-logo" href={props.home || "./"}>Nexora</a>
        <Seg label="Role" options={[["buyer", "Buy"], ["seller", "Sell"]]} value={m.role} onChange={switchRole} disabled={m.phase === "running"} />
        {props.onLogout && <button type="button" className="nx-out" onClick={props.onLogout}>Log out</button>}
        {watch && m.role === "seller" && <button type="button" className="nx-watch" onClick={() => setWatch(false)}>Back to the dashboard</button>}
      </div>
      <Slip {...{ m, o, set, start, again, refresh }} tools={square ? tools : null} thinking={props.thinking} />
      {open && <BankPanel user={props.user} entries={props.entries || []} onExport={props.onExport} onErase={props.onErase} onClose={() => setOpen(false)} />}
      {purse && props.wallets && <WalletPanel {...props.wallets} busy={m.phase === "running"} onClose={() => setPurse(false)} />}
    </div>
  )
}

addPropertyControls(NexoraApp, {
  startAs: { type: ControlType.Enum, title: "Start as", options: ["buyer", "seller"], optionTitles: ["Buyer", "Seller"], defaultValue: "buyer" },
  preview: { type: ControlType.Enum, title: "Canvas shows", options: ["ready", "running"], optionTitles: ["Orders", "A run"], defaultValue: "ready" },
  home: { type: ControlType.Link, title: "Logo link" },
})
