// @ts-nocheck
import { useState } from "react"
import { addPropertyControls, ControlType } from "framer"

const INK = "#0B2F63", LO = 8, HI = 30, CUPS = 5
const pct = (v) => ((v - LO) / (HI - LO)) * 100

const CSS = `
.hg{container-type:inline-size;color:${INK};font-family:"Hanken Grotesk",sans-serif}
.hg *{box-sizing:border-box}
.hg-stage{display:grid;grid-template-columns:300px 1fr;gap:36px;align-items:end}
.hg-say{position:relative;align-self:center;max-width:430px;padding:20px 24px;border-radius:20px 20px 20px 3px;background:${INK};color:#fff;font:600 24px/1.3 "Bricolage Grotesque",sans-serif;min-height:104px;display:flex;align-items:center}
.hg-rope{position:relative;height:104px;margin:38px 22px 0}
.hg-line{position:absolute;left:0;right:0;top:50px;height:6px;border-radius:3px;background:${INK}}
.hg-gap{position:absolute;top:50px;height:6px;background:#2170D9;transition:left .35s,width .35s}
.hg-tick{position:absolute;top:44px;width:4px;height:18px;margin-left:-2px;border-radius:2px}
.hg-pin{position:absolute;top:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;font-weight:600;font-size:15px;white-space:nowrap;pointer-events:none;transition:left .35s cubic-bezier(.2,.9,.3,1.1)}
.hg-pin b{display:grid;place-items:center;width:52px;height:40px;border-radius:9px;font:800 22px "Bricolage Grotesque",sans-serif;font-variant-numeric:tabular-nums}
.hg-pin::after{content:"";width:4px;height:16px;background:${INK}}
.hg-pin.you{top:56px;flex-direction:column-reverse;transition:none}
.hg-pin.you b{background:#2170D9;color:#fff}.hg-pin.seller b{background:#fff}
.hg-pin.floor b{background:#FFB03A}
.hg-rope input{position:absolute;inset:30px -26px 0;width:calc(100% + 52px);height:74px;opacity:0;cursor:grab;margin:0}
.hg-rope input:active{cursor:grabbing}
.hg-rope:has(input:focus-visible) .you b{outline:3px solid ${INK};outline-offset:3px}
.hg-row{display:flex;align-items:center;gap:22px;margin-top:34px;flex-wrap:wrap}
.hg-btn{all:unset;box-sizing:border-box;cursor:pointer;padding:16px 28px;border-radius:10px;background:${INK};color:#fff;font-weight:600;font-size:17px;transition:transform .12s,background .15s}
.hg-btn:hover{background:#2170D9}.hg-btn:active{transform:translateY(2px)}.hg-btn:focus-visible{outline:3px solid #2170D9;outline-offset:3px}
.hg-note{font-size:16px;line-height:1.45;max-width:440px;margin:0}
.hg-cup{transition:transform .4s}.hg-tea{transition:transform .6s;transform-origin:50% 100%}
@container (max-width:620px){.hg-stage{grid-template-columns:150px 1fr;gap:14px}.hg-say{font-size:17px;padding:14px 16px;min-height:90px}.hg-row{margin-top:40px;gap:14px}}
`

// Aarav's stall, drawn face on. The eyes follow the mood and the cups show how long he will stay.
function Aarav({ mood, cups }) {
  const eye = mood === "happy" ? [5, 3] : mood === "cross" ? [8, 3] : [6, 7]
  return (
    <svg viewBox="0 0 300 270" width="100%" aria-hidden="true" style={{ display: "block" }}>
      <rect x="22" y="60" width="10" height="200" fill="#7D5F41" /><rect x="268" y="60" width="10" height="200" fill="#7D5F41" />
      <g style={{ transform: mood === "gone" ? "translateY(120px)" : "none", transition: "transform .6s" }}>
        <rect x="110" y="140" width="80" height="80" rx="4" fill="#3DA5F5" /><rect x="146" y="72" width="8" height="18" fill="#16325C" /><rect x="140" y="62" width="20" height="14" rx="2" fill="#3DA5F5" />
        <rect x="104" y="88" width="92" height="62" rx="6" fill="#F2F7FB" stroke={INK} strokeWidth="2" /><rect x="116" y="104" width="68" height="28" rx="3" fill="#16325C" />
        <rect x={133 - eye[0] / 2} y={118 - eye[1] / 2} width={eye[0] + 2} height={eye[1] + 1} fill="#8FE3FF" /><rect x={165 - eye[0] / 2} y={118 - eye[1] / 2} width={eye[0] + 2} height={eye[1] + 1} fill="#8FE3FF" />
        {mood === "cross" && <><path d="M126 110l13 4M174 110l-13 4" stroke="#8FE3FF" strokeWidth="3" /></>}
      </g>
      <rect x="10" y="206" width="280" height="54" fill="#C99B68" /><rect x="4" y="198" width="292" height="10" rx="2" fill="#7D5F41" />
      {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${6 + i * 36} 14h36v42a18 18 0 0 1-36 0z`} fill={i % 2 ? "#fff" : "#2170D9"} />)}
      {Array.from({ length: CUPS }, (_, i) => {
        const full = i < cups
        return (
          <g key={i} className="hg-cup" style={{ transform: `translate(${34 + i * 48}px,170px) rotate(${full ? 0 : 6}deg)` }}>
            <path d="M2 4h28l-4 24H6z" fill="#fff" stroke={INK} strokeWidth="2" /><path className="hg-tea" d="M4.500 10h23l-2.600 16H7z" fill="#D9744A" style={{ transform: `scaleY(${full ? 1 : 0})` }} />
          </g>
        )
      })}
    </svg>
  )
}

const deal = () => ({ ask: 26, last: LO, offer: 14, floor: 17 + Math.floor(Math.random() * 4), cups: CUPS, tries: [], over: null, mood: "open", say: "I want 26 credits for 500 weather rows." })

/**
 * Bargain against Aarav before his tea runs out.
 *
 * @framerSupportedLayoutWidth fixed
 * @framerSupportedLayoutHeight auto
 */
export default function HaggleGame(props) {
  const [g, setG] = useState(() => ({ ...deal(), floor: 18 }))
  const offer = () => setG((s) => {
    const o = s.offer, tries = [...s.tries, o]
    if (o >= s.ask) return { ...s, tries, over: "deal", price: s.ask, mood: "happy", say: `${s.ask} works, so we have a deal.` }
    const low = o < s.ask * 0.6, cups = Math.max(0, s.cups - (low ? 2 : 1))
    const ask = low ? s.ask : Math.max(s.floor, Math.min(s.ask - 1, Math.round(s.ask - (s.ask - Math.max(o, s.floor)) * 0.45)))
    if (o >= ask) return { ...s, tries, ask: o, over: "deal", price: o, mood: "happy", say: `${o} works, so we have a deal.` }
    if (cups === 0) return { ...s, tries, cups, over: "gone", mood: "gone", say: "My tea is finished, and so are we." }
    const say = low ? `${o} is an insult, so I drank two cups.` : ask === s.floor ? `${ask}, and I can’t go lower.` : `I’ll take ${ask} from you.`
    return { ...s, tries, ask, cups, last: o, mood: low ? "cross" : "open", say }
  })
  const note = g.over === "deal"
    ? g.price === g.floor ? `You paid ${g.price}, which is the lowest Aarav would ever take.` : `You paid ${g.price}. Aarav would have gone down to ${g.floor}.`
    : g.over === "gone" ? `Aarav left without a sale. He would have said yes to ${g.floor}.`
    : g.offer === g.last && g.tries.length ? "Drag your price up. Offering the same again only costs you tea." : "Drag your price, then make the offer. Each offer costs Aarav a cup of tea."
  return (
    <div className="hg" style={{ width: "100%", ...props.style }}>
      <style>{CSS}</style>
      <div className="hg-stage">
        <Aarav mood={g.mood} cups={g.cups} />
        <div className="hg-say" role="status">{g.say}</div>
      </div>
      <div className="hg-rope">
        <div className="hg-line" />
        <div className="hg-gap" style={{ left: `${pct(Math.min(g.offer, g.ask))}%`, width: `${Math.max(0, pct(g.ask) - pct(Math.min(g.offer, g.ask)))}%` }} />
        {g.tries.map((t, i) => <i key={i} className="hg-tick" style={{ left: `${pct(t)}%`, background: "#2170D9" }} />)}
        {g.over && <div className="hg-pin floor" style={{ left: `${pct(g.floor)}%`, opacity: g.price === g.floor ? 0 : 1 }}><b>{g.floor}</b></div>}
        <div className="hg-pin seller" style={{ left: `${pct(g.ask)}%` }}><b>{g.ask}</b></div>
        <div className="hg-pin you" style={{ left: `${pct(g.offer)}%` }}><b>{g.offer}</b></div>
        <input type="range" aria-label="Your price in credits" min={LO} max={HI} step="1" value={g.offer} disabled={!!g.over} onChange={(e) => { const o = Math.max(g.last, Math.min(g.ask, Number(e.target.value))); setG((s) => ({ ...s, offer: o })) }} />
      </div>
      <div className="hg-row">
        <button type="button" className="hg-btn" onClick={() => (g.over ? setG(deal()) : offer())}>{g.over ? "Play another round" : `Offer ${g.offer} credits`}</button>
        <p className="hg-note">{note}</p>
      </div>
    </div>
  )
}

addPropertyControls(HaggleGame, {})
