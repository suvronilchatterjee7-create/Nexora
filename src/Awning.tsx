// @ts-nocheck
import { useEffect, useRef, useState } from "react"
import { addPropertyControls, ControlType } from "framer"

/**
 * A striped market awning. The scallops swing when the pointer brushes past.
 *
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight fixed
 */
export default function Awning(props) {
  const { colorA = "#FFDB4D", colorB = "#FFFFFF", stripe = 72, style } = props
  const ref = useRef(null), [n, setN] = useState(20)
  useEffect(() => {
    const el = ref.current
    const fit = () => setN(Math.max(4, Math.round(el.clientWidth / stripe)))
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [stripe])
  const brush = (e) => {
    const r = ref.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * n
    Array.from(ref.current.children).forEach((c, i) => { const d = Math.abs(i + 0.5 - x); c.style.transform = d < 3 ? `scaleY(${1 + (3 - d) * 0.09})` : "none" })
  }
  const rest = () => Array.from(ref.current.children).forEach((c) => { c.style.transform = "none" })
  return (
    <div ref={ref} aria-hidden="true" onPointerMove={brush} onPointerLeave={rest} style={{ display: "flex", width: "100%", height: "100%", overflow: "visible", ...style }}>
      {Array.from({ length: n }, (_, i) => <div key={i} style={{ flex: 1, height: "100%", background: i % 2 ? colorB : colorA, borderRadius: "0 0 999px 999px", transformOrigin: "50% 0", transition: "transform .5s cubic-bezier(.2,1.6,.4,1)" }} />)}
    </div>
  )
}

addPropertyControls(Awning, {
  colorA: { type: ControlType.Color, title: "Stripe A", defaultValue: "#FFDB4D" },
  colorB: { type: ControlType.Color, title: "Stripe B", defaultValue: "#FFFFFF" },
  stripe: { type: ControlType.Number, title: "Stripe width", min: 24, max: 160, defaultValue: 72 },
})
