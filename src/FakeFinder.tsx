// @ts-nocheck
import { useEffect, useRef, useState } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"

// Two test files of 500 rows. One has 500 different rows; the other repeats itself after row 210.
const INK = "#0B2F63", ROWS = 500, UNIQUE = 210, COLS = 25, LIMIT = 2000
const rowText = (i) => `2026-12-${String(1 + (i % 28)).padStart(2, "0")}, ${String(i % 24).padStart(2, "0")}:00, ward ${100 + i}, ${18 + ((i * 7) % 15)}.${i % 10}C, ${40 + ((i * 11) % 55)}%`
const VISIBLE = (() => { let n = 0, c = 0; while (n < ROWS && c + rowText(n).length + 1 <= LIMIT) c += rowText(n++).length + 1; return n })()

const CSS = `
.ff{container-type:inline-size;color:${INK};font-family:"Hanken Grotesk",sans-serif}.ff *{box-sizing:border-box}
.ff-files{display:grid;grid-template-columns:1fr 1fr;gap:56px}
.ff-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px}
.ff-head h3{margin:0;font:700 28px "Bricolage Grotesque",sans-serif}
.ff-head span{font-size:16px;font-variant-numeric:tabular-nums}
.ff canvas{display:block;width:100%;cursor:crosshair;touch-action:pan-y}
.ff-row{min-height:27px;margin:12px 0 0;font:500 15px/1.5 "Hanken Grotesk",sans-serif;font-variant-numeric:tabular-nums}
.ff-bar{display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin-top:28px}
.ff-btn{all:unset;box-sizing:border-box;cursor:pointer;padding:15px 24px;border-radius:10px;font-weight:600;font-size:16px;box-shadow:inset 0 0 0 2px ${INK};transition:background .15s}
.ff-btn:hover{background:#E3F3FF}.ff-btn:focus-visible{outline:3px solid #2170D9;outline-offset:3px}
.ff-btn.main{background:#2170D9;color:#fff;box-shadow:none}.ff-btn.main:hover{background:${INK}}
.ff-verdict{margin:0;flex:1 1 320px;font-size:17px;line-height:1.45}
.ff-pick{all:unset;cursor:pointer;font-weight:600;font-size:15px;text-decoration:underline;text-underline-offset:4px;color:#1A5FBC}.ff-pick:focus-visible{outline:3px solid #2170D9}
@container (max-width:700px){.ff-files{grid-template-columns:1fr;gap:30px}.ff-btn{width:100%;text-align:center}.ff-verdict{flex-basis:100%}}
`

function Grid({ fake, scan, mode, hover, onHover }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    const draw = () => {
      const w = c.clientWidth, cell = w / COLS, h = cell * (ROWS / COLS), d = globalThis.devicePixelRatio || 1
      if (!w) return
      if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.height = h + "px" }
      const g = c.getContext("2d")
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h)
      const at = (i) => [(i % COLS + 0.5) * cell, (Math.floor(i / COLS) + 0.5) * cell]
      for (let i = 0; i < ROWS; i++) {
        const [x, y] = at(i), read = i < scan, copy = fake && i >= UNIQUE
        g.fillStyle = !read ? "#C6DDF2" : copy && mode === "count" ? "#D9412F" : "#2170D9"
        const r = cell * (read ? 0.36 : 0.28)
        if (read && copy && mode === "count") g.fillRect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8)
        else { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
      }
      if (hover != null) {
        const [x, y] = at(hover), origin = fake && hover >= UNIQUE ? hover % UNIQUE : null
        g.lineWidth = 3; g.strokeStyle = INK
        g.beginPath(); g.arc(x, y, cell * 0.5, 0, 7); g.stroke()
        if (origin != null && mode === "count" && scan >= ROWS) { const [a, b] = at(origin); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + a) / 2 + cell * 2, (y + b) / 2, a, b); g.stroke(); g.beginPath(); g.arc(a, b, cell * 0.5, 0, 7); g.stroke() }
      }
    }
    draw()
    const ro = new ResizeObserver(draw); ro.observe(c)
    return () => ro.disconnect()
  }, [fake, scan, mode, hover])
  const point = (e) => {
    const r = ref.current.getBoundingClientRect(), cell = r.width / COLS
    const x = Math.floor((e.clientX - r.left) / cell), y = Math.floor((e.clientY - r.top) / cell)
    onHover(x >= 0 && x < COLS && y >= 0 && y < ROWS / COLS ? y * COLS + x : null)
  }
  return <canvas ref={ref} onPointerMove={point} onPointerDown={point} onPointerLeave={() => onHover(null)} role="img" aria-label={`500 rows drawn as dots, ${scan} read so far`} />
}

/**
 * Two files that look the same. Read the start, or count every row.
 *
 * @framerSupportedLayoutWidth fixed
 * @framerSupportedLayoutHeight auto
 */
export default function FakeFinder(props) {
  const still = RenderTarget.current() === RenderTarget.canvas || RenderTarget.current() === RenderTarget.export
  const [fakeIs, setFake] = useState("B")
  const [mode, setMode] = useState(still ? "count" : null), [scan, setScan] = useState(still ? ROWS : 0)
  const [hover, setHover] = useState({}), [guess, setGuess] = useState(null)
  useEffect(() => { if (!still) setFake(Math.random() < 0.5 ? "A" : "B") }, [still])
  const goal = mode === "read" ? VISIBLE : mode === "count" ? ROWS : 0
  useEffect(() => {
    if (still || scan >= goal) return
    const id = requestAnimationFrame(() => setScan((s) => Math.min(goal, s + (mode === "read" ? 1 : 6))))
    return () => cancelAnimationFrame(id)
  }, [scan, goal, mode, still])
  const run = (m) => { setMode(m); setScan(0) }
  const done = mode && scan >= goal
  const verdict = !mode ? "One of these files is padded with copies. Point at the dots to read the rows, then say which file you would refuse."
    : !done ? `Reading row ${scan} of each file.`
    : mode === "read" ? `The first ${LIMIT.toLocaleString("en")} characters hold ${VISIBLE} rows, and both files match perfectly. The cheat would be paid.`
    : `File ${fakeIs} has only ${UNIQUE} unique rows, and the other ${ROWS - UNIQUE} are copies.${guess ? (guess === fakeIs ? " You called it before the count." : " You had picked the honest one.") : ""}`
  return (
    <div className="ff" style={{ width: "100%", ...props.style }}>
      <style>{CSS}</style>
      <div className="ff-files">
        {["A", "B"].map((f) => {
          const i = hover[f]
          return (
            <div key={f}>
              <div className="ff-head"><h3>File {f}</h3>{mode === "count" && done ? <span>{f === fakeIs ? UNIQUE : ROWS} unique rows</span> : <button type="button" className="ff-pick" onClick={() => setGuess(f)}>{guess === f ? "You would refuse this one" : "I would refuse this one"}</button>}</div>
              <Grid fake={f === fakeIs} scan={scan} mode={mode} hover={i} onHover={(n) => setHover((h) => (h[f] === n ? h : { ...h, [f]: n }))} />
              <p className="ff-row">{i == null ? "Each dot is one row of weather data." : `Row ${i + 1}: ${rowText(f === fakeIs ? i % UNIQUE : i)}`}</p>
            </div>
          )
        })}
      </div>
      <div className="ff-bar">
        <button type="button" className="ff-btn" onClick={() => run("read")}>Read the first 2,000 characters</button>
        <button type="button" className="ff-btn main" onClick={() => run("count")}>Count every row</button>
        <p className="ff-verdict" role="status">{verdict}</p>
      </div>
    </div>
  )
}

addPropertyControls(FakeFinder, {})
