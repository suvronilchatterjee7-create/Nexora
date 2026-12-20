// @ts-nocheck
import { useEffect, useRef, useState } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"
import { Market, mountMarket, loadThree, skyAt, LABEL_CSS } from "./NexoraEngine.tsx"

const INK = "#0B2F63"
const fresh = (seed, role = "buyer", agentName = "Arya") => { const m = new Market({ budget: 500, target: 500, stock: 30, agentName, role, seed }); m.start(); return m }

const CSS = `${LABEL_CSS}
.lm-dock{position:absolute;right:40px;bottom:34px;display:flex;align-items:center;gap:26px;padding:12px 22px 12px 14px;border-radius:14px;background:#fff;color:${INK};font:500 15px/1.3 "Hanken Grotesk",sans-serif;box-shadow:0 2px 0 #0B2F631f}
.lm-cheat{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;cursor:grab;touch-action:none;padding:8px 14px 8px 8px;border-radius:9px;font-weight:600;transition:background .15s}
.lm-cheat:hover{background:#FFE9E6}.lm-cheat:active{cursor:grabbing}.lm-cheat:focus-visible{outline:3px solid #2170D9}
.lm-cheat[aria-disabled=true]{cursor:default;background:#F2F8FF}
.lm-day{display:flex;align-items:center;gap:12px;font-weight:600}
.lm-day input{width:130px;accent-color:#2170D9;cursor:pointer}
.lm-ghost{position:fixed;z-index:9999;pointer-events:none;transform:translate(-50%,-70%) rotate(-6deg)}
.lm-root{container-type:size;isolation:isolate}
.lm-doing{position:absolute;right:40px;bottom:128px;margin:0;padding:8px 14px;border-radius:8px;background:#FFDB4D;color:#0B2F63;font:600 15px/1.3 "Hanken Grotesk",sans-serif}
@container (max-width:800px){.lm-doing{left:16px;right:auto;bottom:132px;max-width:calc(100% - 32px);box-sizing:border-box}.lm-dock{left:16px;right:16px;bottom:16px;flex-direction:column;align-items:stretch;gap:8px;padding:10px}.lm-day{justify-content:space-between;padding:0 8px 4px}.lm-day input{flex:1}}
`

export function CheatIcon({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="9" y="21" width="22" height="15" rx="2" fill="#C9302A" /><rect x="10" y="6" width="20" height="16" rx="2" fill="#F2F7FB" stroke="#0B2F63" strokeWidth="1.5" />
      <rect x="13" y="11" width="14" height="6" fill="#16325C" /><rect x="15" y="12.5" width="3" height="3" fill="#FF6A5E" /><rect x="22" y="12.5" width="3" height="3" fill="#FF6A5E" />
      <rect x="19" y="2" width="2" height="4" fill="#16325C" />
    </svg>
  )
}

/**
 * The live 3D market, running by itself, with a cheat to drag in and a time of day to set.
 *
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any
 */
export default function LiveMarket(props) {
  const { shift = 0.16, lift = 0.02, zoom = 0.88, dock = true, caption = false, agentName = "Arya", role = "buyer", followYou = false, style } = props
  const host = useRef(null), labels = useRef(null), api = useRef(null), market = useRef(null)
  const [time, setTime] = useState(0.5), [failed, setFailed] = useState(false), [ghost, setGhost] = useState(null), [loose, setLoose] = useState(null), [follow, setFollow] = useState(followYou ? "you" : null), [doing, setDoing] = useState("")
  const mine = useRef([role, agentName])
  mine.current = [role, agentName]
  const still = RenderTarget.current() === RenderTarget.canvas || RenderTarget.current() === RenderTarget.export

  useEffect(() => {
    let gone = false, timer
    market.current = fresh(still ? 12 : undefined, ...mine.current)
    if (still) for (let i = 0; i < 115; i++) market.current.update(0.1)
    loadThree().then((lib) => {
      if (gone) return
      const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      api.current = mountMarket(lib, host.current, labels.current, () => market.current, { shift, lift, zoom, liftSmall: 0.16, parallax: !calm, still, onSelect: (id) => setFollow((f) => (f === id ? null : id)) })
      api.current.follow(followYou ? "you" : null)
      if (still) return
      let last = performance.now()
      timer = setInterval(() => {
        const now = performance.now(), m = market.current
        if (api.current?.seen) m.update((now - last) / 1000)
        last = now
        if (m.phase === "done") market.current = fresh(undefined, ...mine.current)
        setDoing(`${m.you.name}: ${m.you.status}`)
        setLoose(m.scammer ? m.scammer.name : null)
      }, 33)
    }).catch((e) => { console.error(e); setFailed(true) })
    return () => { gone = true; clearInterval(timer); api.current?.destroy(); api.current = null }
  }, [shift, lift, zoom, still, role])
  useEffect(() => { api.current?.setTime(time) }, [time])
  useEffect(() => { if (market.current) market.current.you.name = agentName }, [agentName, role])
  useEffect(() => { api.current?.follow(follow) }, [follow])

  // Drag the cheat onto the square, or just click to drop it on an empty pitch.
  const grab = (e) => {
    if (loose || !api.current) return
    e.preventDefault()
    const x0 = e.clientX, y0 = e.clientY
    api.current.arm(true)
    setGhost([x0, y0])
    const move = (ev) => { setGhost([ev.clientX, ev.clientY]); api.current?.pitchAt(ev.clientX, ev.clientY) }
    const up = (ev) => {
      globalThis.removeEventListener("pointermove", move); globalThis.removeEventListener("pointerup", up)
      const moved = Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8
      const pitch = moved ? api.current?.pitchAt(ev.clientX, ev.clientY) : 4
      api.current?.arm(false); setGhost(null)
      if (pitch != null) { setFollow(null); market.current.releaseScammer(pitch) }
    }
    globalThis.addEventListener("pointermove", move); globalThis.addEventListener("pointerup", up)
  }
  const key = (e) => { if ((e.key === "Enter" || e.key === " ") && !loose) { e.preventDefault(); market.current.releaseScammer(4) } }

  return (
    <div className="lm-root" style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", background: skyAt(time), transition: "background .3s", ...style }}>
      <style>{CSS}</style>
      <div ref={host} style={{ position: "absolute", inset: 0 }} role="img" aria-label="A 3D market where bots walk between stalls, haggle and pay into a vault" />
      <div ref={labels} className="nx-labels" />
      {failed && <p style={{ position: "absolute", right: 60, top: "45%", width: 300, color: INK, font: '500 16px/1.5 "Hanken Grotesk",sans-serif' }}>The 3D market needs WebGL, and this browser could not start it.</p>}
      {caption && doing && <p className="lm-doing">{doing}</p>}
      {dock && (
        <div className="lm-dock">
          <button type="button" className="lm-cheat" aria-disabled={!!loose} onPointerDown={grab} onKeyDown={key}>
            <CheatIcon /><span>{loose ? `${loose} is trading now` : "Drag this cheat into the market"}</span>
          </button>
          <label className="lm-day">Time of day<input type="range" min="0" max="1" step="0.01" value={time} onChange={(e) => setTime(Number(e.target.value))} /></label>
        </div>
      )}
      {ghost && <div className="lm-ghost" style={{ left: ghost[0], top: ghost[1] }}><CheatIcon size={72} /></div>}
    </div>
  )
}

addPropertyControls(LiveMarket, {
  shift: { type: ControlType.Number, title: "Shift right", min: -0.4, max: 0.4, step: 0.01, defaultValue: 0.16 },
  lift: { type: ControlType.Number, title: "Move down", min: -0.3, max: 0.3, step: 0.01, defaultValue: 0.02 },
  zoom: { type: ControlType.Number, title: "Zoom", min: 0.5, max: 2, step: 0.01, defaultValue: 0.88 },
  dock: { type: ControlType.Boolean, title: "Controls", defaultValue: true },
})
