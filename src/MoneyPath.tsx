// @ts-nocheck
import { useRef, useState, useLayoutEffect } from "react"
import { addPropertyControls, ControlType } from "framer"

const INK = "#0B2F63"
// Both routes share the first three stops and part ways after the check.
const START = "M60 170 C170 60 250 60 350 150 S540 260 650 170"
const ROUTE = { honest: START + " S850 40 960 80", cheat: START + " S850 310 960 262" }
const STOPS = [
  { at: 0, x: 60, y: 170, t: "Agree", say: () => "Your agent and the seller settle on 19 credits. The seller has already left a 30 credit deposit." },
  { at: 0.34, x: 350, y: 150, t: "Lock", say: () => "The 19 credits go into the vault, so the seller can’t touch them yet." },
  { at: 0.68, x: 650, y: 170, t: "Check", say: (c) => (c ? "Myra counts the goods and finds copies among the rows." : "Myra counts the goods, and every row checks out.") },
  { at: 1, x: 960, t: "Settle", say: (c) => (c ? "You get your 19 back and 15 from the deposit. Myra earns the other 15 for catching the cheat." : "The vault pays the seller 19 credits, and the deposit stays safe.") },
]

const CSS = `
.mp{container-type:inline-size;color:${INK};font-family:"Hanken Grotesk",sans-serif}.mp *{box-sizing:border-box}
.mp-top{display:flex;gap:0;margin-bottom:8px}
.mp-top button{all:unset;box-sizing:border-box;cursor:pointer;padding:13px 22px;font-weight:600;font-size:16px;background:#fff;transition:background .15s}
.mp-top button:first-child{border-radius:10px 0 0 10px}.mp-top button:last-child{border-radius:0 10px 10px 0}
.mp-top button[aria-pressed=true]{background:${INK};color:#fff}.mp-top button:focus-visible{outline:3px solid #2170D9;outline-offset:2px}
.mp-track{position:relative}
.mp-track input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:grab;margin:0}.mp-track input:active{cursor:grabbing}
.mp-track svg{display:block;width:100%;height:auto;overflow:visible}
.mp-track:has(input:focus-visible) .coin{stroke:${INK};stroke-width:6}
.mp-say{margin:6px 0 0;min-height:66px;max-width:640px;font:600 24px/1.35 "Bricolage Grotesque",sans-serif}
.mp-track text{font:700 19px "Hanken Grotesk",sans-serif;fill:${INK}}
@container (max-width:700px){.mp-say{font-size:19px;min-height:104px}.mp-track text{font-size:34px}.mp-top button{flex:1;text-align:center;padding:13px 10px}}
`

/**
 * Drag a coin through a deal and see where the credits end up.
 *
 * @framerSupportedLayoutWidth fixed
 * @framerSupportedLayoutHeight auto
 */
export default function MoneyPath(props) {
  const [cheat, setCheat] = useState(false), [t, setT] = useState(0.34)
  const path = useRef(null), [p, setP] = useState({ x: 350, y: 150 }), [len, setLen] = useState(1200)
  useLayoutEffect(() => { const el = path.current, L = el.getTotalLength(); setLen(L); const q = el.getPointAtLength(L * t); setP({ x: q.x, y: q.y }) }, [t, cheat])
  let stop = 0
  STOPS.forEach((s, i) => { if (t >= s.at - 0.08) stop = i })
  const settled = stop === 3
  const endY = cheat ? 262 : 80
  return (
    <div className="mp" style={{ width: "100%", ...props.style }}>
      <style>{CSS}</style>
      <div className="mp-top" role="group" aria-label="Kind of seller">
        <button type="button" aria-pressed={!cheat} onClick={() => setCheat(false)}>With an honest seller</button>
        <button type="button" aria-pressed={cheat} onClick={() => setCheat(true)}>With a cheat</button>
      </div>
      <div className="mp-track">
        <svg viewBox="0 0 1040 330" aria-hidden="true">
          <path d={cheat ? ROUTE.honest : ROUTE.cheat} fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" opacity=".55" />
          <path ref={path} d={cheat ? ROUTE.cheat : ROUTE.honest} fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" />
          <path d={cheat ? ROUTE.cheat : ROUTE.honest} fill="none" stroke={cheat && t > 0.68 ? "#D9412F" : "#2170D9"} strokeWidth="14" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - t)} />
          {STOPS.map((s, i) => {
            const y = i === 3 ? endY : s.y
            return (
              <g key={s.t}>
                <circle cx={s.x} cy={y} r="17" fill={i <= stop ? INK : "#fff"} stroke={INK} strokeWidth="4" />
                <text x={s.x} y={y + (i === 1 ? -34 : 50)} textAnchor="middle">{i + 1} {s.t}</text>
              </g>
            )
          })}
          {settled && cheat && <g><circle cx="905" cy="196" r="22" fill="#FFB03A" stroke={INK} strokeWidth="3" /><text x="905" y="203" textAnchor="middle">15</text><circle cx="1012" cy="196" r="22" fill="#FFB03A" stroke={INK} strokeWidth="3" /><text x="1012" y="203" textAnchor="middle">15</text></g>}
          <g transform={`translate(${p.x} ${p.y})`}><circle className="coin" r="33" fill="#FFDB4D" stroke={INK} strokeWidth="4" /><text y="8" textAnchor="middle" style={{ fontSize: 24, fontWeight: 800 }}>19</text></g>
        </svg>
        <input type="range" aria-label="Move the 19 credits through the deal" min="0" max="1" step="0.005" value={t} onChange={(e) => setT(Number(e.target.value))} />
      </div>
      <p className="mp-say" role="status">{STOPS[stop].say(cheat)}</p>
    </div>
  )
}

addPropertyControls(MoneyPath, {})
