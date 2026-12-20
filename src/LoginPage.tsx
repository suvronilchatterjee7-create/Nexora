// @ts-nocheck
import { useId, useState } from "react"
import { addPropertyControls } from "framer"
import { NAME_IDEAS, nameProblem } from "./NexoraEngine.tsx"
import LiveMarket from "./LiveMarket.tsx"
import Awning from "./Awning.tsx"

const INK = "#0B2F63"
const CSS = `
.lg{display:grid;grid-template-columns:minmax(460px,42%) 1fr;min-height:100vh;min-height:100dvh;color:${INK};font:400 17px/1.5 "Hanken Grotesk",sans-serif;background:#FFDB4D}
.lg *{box-sizing:border-box}
.lg-side{display:flex;flex-direction:column;padding:28px 64px 48px;min-width:0}
.lg-logo{font:800 32px/1 "Bricolage Grotesque",sans-serif;letter-spacing:-.03em;color:${INK};text-decoration:none;align-self:flex-start}
.lg-form{margin:auto 0;padding-top:32px;max-width:460px;width:100%}
.lg h1{margin:0 0 30px;font:800 52px/1 "Bricolage Grotesque",sans-serif;letter-spacing:-.03em;text-wrap:balance}
.lg label,.lg legend{display:block;font-weight:600;font-size:16px;padding:0;margin:0 0 8px}
.lg input.box{width:100%;padding:14px 16px;border:2px solid ${INK};border-radius:10px;background:#fff;color:${INK};font:500 18px "Hanken Grotesk",sans-serif}
.lg input.agent{font:800 26px "Bricolage Grotesque",sans-serif;letter-spacing:-.02em;padding:11px 16px}
.lg input.box:focus{outline:3px solid #2170D9;outline-offset:2px}.lg input[aria-invalid=true]{border-color:#B3261E}
.lg-field{margin:0 0 22px;border:0;padding:0;min-width:0}
.lg-bad{margin:8px 0 0;font-weight:600;color:#9B1C14}
.lg-known{margin:8px 0 0;font-weight:600}.lg h1{overflow-wrap:anywhere}.lg-ideas button{overflow-wrap:anywhere}
.lg-ideas{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;margin-top:10px}
.lg-ideas button{all:unset;cursor:pointer;font-weight:600;font-size:16px;padding:4px 0;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px}
.lg-ideas button:hover{color:#174FA0}.lg-ideas button:focus-visible{outline:3px solid #2170D9;outline-offset:3px}
.lg-role{display:grid;grid-template-columns:1fr 1fr;border-radius:10px;overflow:hidden;background:#fff;border:2px solid ${INK}}
.lg-role label{margin:0;padding:12px 16px;cursor:pointer;text-align:center;transition:background .15s}
.lg-role label:hover{background:#E3F3FF}.lg-role input{position:absolute;opacity:0}
.lg-role label:has(:checked){background:${INK};color:#fff}.lg-role label:has(:focus-visible){outline:3px solid #2170D9;outline-offset:-5px}
.lg-tabs{margin:0 0 22px}.lg-tabs button{all:unset;box-sizing:border-box;cursor:pointer;padding:11px 12px;text-align:center;font-weight:600;font-size:16px}.lg-tabs button:hover{background:#E3F3FF}.lg-tabs button[aria-pressed=true]{background:${INK};color:#fff}.lg-tabs button:focus-visible{outline:3px solid #2170D9;outline-offset:-5px}
.lg-go:disabled{opacity:.6;cursor:default}.lg-go{all:unset;box-sizing:border-box;width:100%;margin-top:6px;padding:18px 24px;border-radius:10px;background:${INK};color:#fff;font-weight:600;font-size:18px;text-align:center;cursor:pointer;transition:background .15s,transform .12s}
.lg-go:hover{background:#2170D9}.lg-go:active{transform:translateY(2px)}.lg-go:focus-visible{outline:3px solid #2170D9;outline-offset:3px}
.lg-note{margin:16px 0 0;font-size:15px}
.lg-view{position:sticky;top:0;height:100vh;height:100dvh;min-width:0;background:#BDE6FF}
.lg-awn{position:absolute;inset:0 0 auto;height:58px;z-index:2}
@media (min-width:901px) and (max-height:1020px){.lg-side{padding-top:20px;padding-bottom:20px}.lg-form{padding-top:12px}.lg h1{font-size:40px;margin-bottom:18px}.lg-field{margin-bottom:14px}.lg-field>label,.lg legend{margin-bottom:5px}.lg input.box{padding-top:10px;padding-bottom:10px}.lg input.agent{padding-top:7px;padding-bottom:7px}.lg-ideas{margin-top:6px}.lg-tabs{margin-bottom:14px}.lg-tabs button{padding:8px 12px}.lg-go{padding:14px 24px}.lg-note{margin-top:10px}}
@media (max-width:900px){.lg{grid-template-columns:1fr}.lg-view{order:-1;position:relative;height:260px}.lg-awn{height:40px}.lg-side{padding:22px 20px 40px}.lg-form{padding-top:24px}.lg h1{font-size:38px;margin-bottom:24px}}
`

/**
 * Log in by naming yourself and your agent. The 3D view shows the agent wearing the name as you type.
 *
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight auto
 */
export default function LoginPage(props) {
  const id = useId()
  const known = props.accounts || [], clean = (e) => e.trim().toLowerCase()
  const [email, setEmail] = useState(props.profile?.email || "")
  const account = known.find((a) => a.email === clean(email))
  // With a server there are two forms. Someone remembered only by this browser still has to choose a password.
  const online = !!props.server, moving = online && account && !account.server
  const [fresh, setFresh] = useState(online && !known.some((a) => a.server)), [password, setPassword] = useState(""), [busy, setBusy] = useState(false), [problem, setProblem] = useState("")
  const full = !online || fresh, deals = account ? props.dealsFor?.(account.email) ?? 0 : 0
  const [name, setName] = useState(props.profile?.name || ""), [agent, setAgent] = useState(props.profile?.agentName || ""), [role, setRole] = useState(props.profile?.role || "buyer")
  const [tried, setTried] = useState(false), [from, setFrom] = useState(0)
  const shown = agent.trim() || "Your agent", clash = nameProblem(agent)
  const nameBad = tried && !name.trim() ? "Tell us your name so the agent knows who it works for." : null
  const agentBad = clash && (tried || agent.trim()) ? clash : null
  const ideas = Array.from({ length: 4 }, (_, i) => NAME_IDEAS[(from + i) % NAME_IDEAS.length])
  const emailBad = tried && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean(email)) ? "Enter a full email address, like name@example.com." : null
  // A remembered email fills in the rest. Leaving it clears those details again, unless they were changed.
  const typeEmail = (v) => {
    const next = known.find((a) => a.email === clean(v))
    setEmail(v); setProblem("")
    if (online && next) setFresh(!next.server)
    if (next && next !== account) { setName(next.name); setAgent(next.agentName); setRole(next.role) }
    else if (!next && account) { if (name === account.name) setName(""); if (agent === account.agentName) setAgent("") }
  }
  const weak = online && (fresh ? password.length < 8 : !password), passwordBad = tried && weak ? (fresh ? "Use at least 8 characters." : "Enter your password.") : null
  const submit = async (e) => {
    e.preventDefault(); setTried(true); setProblem("")
    const bad = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean(email)) ? "e" : weak ? "p" : full && !name.trim() ? "n" : full && clash ? "a" : null
    if (bad) { e.currentTarget.querySelector(`[id="${id}${bad}"]`).focus(); return }
    setBusy(true)
    const r = await props.onLogin?.({ email: clean(email), name: name.trim(), agentName: agent.trim(), role, ...(online ? { password, fresh } : {}) })
    if (r?.error) { setProblem(r.error); setBusy(false) }
  }
  return (
    <main className="lg" style={props.style}>
      <style>{CSS}</style>
      <div className="lg-side">
        <a className="lg-logo" href="/">Nexora</a>
        <form className="lg-form" onSubmit={submit} noValidate>
          <h1>{account ? `Welcome back, ${account.name}` : full ? "Name your agent and log in" : "Log in to your market"}</h1>
          {online && <div className="lg-role lg-tabs" role="group" aria-label="New or returning">{[[false, "Log in"], [true, "Create account"]].map(([v, t]) => <button type="button" key={t} aria-pressed={fresh === v} onClick={() => { setFresh(v); setTried(false); setProblem("") }}>{t}</button>)}</div>}
          <div className="lg-field">
            <label htmlFor={`${id}e`}>Your email</label>
            <input id={`${id}e`} className="box" type="email" autoComplete="email" maxLength={120} value={email} aria-invalid={!!emailBad} aria-describedby={`${id}eh`} onChange={(e) => typeEmail(e.target.value)} />
            <div id={`${id}eh`} role="status">
              {emailBad && <p className="lg-bad">{emailBad}</p>}
              {moving && <p className="lg-known">Choose a password to keep {deals ? `your ${deals} saved ${deals === 1 ? "deal" : "deals"}` : "your details"} on the server.</p>}
              {account && !online && <p className="lg-known">{deals ? `We found your agent and ${deals} saved ${deals === 1 ? "deal" : "deals"}.` : "We found your agent and your details."}</p>}
            </div>
            {!email && known.length > 0 && <div className="lg-ideas" role="group" aria-label="People who have logged in here">{known.slice(0, 3).map((a) => <button type="button" key={a.email} onClick={() => typeEmail(a.email)}>{a.email}</button>)}</div>}
          </div>
          {online && <div className="lg-field">
            <label htmlFor={`${id}p`}>{fresh ? "Choose a password" : "Your password"}</label>
            <input id={`${id}p`} className="box" type="password" autoComplete={fresh ? "new-password" : "current-password"} maxLength={200} value={password} aria-invalid={!!passwordBad} aria-describedby={passwordBad ? `${id}pe` : undefined} onChange={(e) => { setPassword(e.target.value); setProblem("") }} />
            {passwordBad && <p className="lg-bad" id={`${id}pe`} role="alert">{passwordBad}</p>}
          </div>}
          {full && <>
          <div className="lg-field">
            <label htmlFor={`${id}n`}>Your name</label>
            <input id={`${id}n`} className="box" type="text" autoComplete="given-name" maxLength={30} value={name} aria-invalid={!!nameBad} aria-describedby={nameBad ? `${id}ne` : undefined} onChange={(e) => setName(e.target.value)} />
            {nameBad && <p className="lg-bad" id={`${id}ne`} role="alert">{nameBad}</p>}
          </div>
          <div className="lg-field">
            <label htmlFor={`${id}a`}>Your agent’s name</label>
            <input id={`${id}a`} className="box agent" type="text" autoComplete="off" maxLength={12} value={agent} aria-invalid={!!agentBad} aria-describedby={agentBad ? `${id}ae` : undefined} onChange={(e) => setAgent(e.target.value)} />
            {agentBad && <p className="lg-bad" id={`${id}ae`} role="alert">{agentBad}</p>}
            <div className="lg-ideas" role="group" aria-label="Name ideas">
              {ideas.map((n) => <button type="button" key={n} onClick={() => setAgent(n)}>{n}</button>)}
              <button type="button" onClick={() => setFrom((f) => (f + 4) % NAME_IDEAS.length)}>Show other names</button>
            </div>
          </div>
          <fieldset className="lg-field">
            <legend>What will your agent do?</legend>
            <div className="lg-role">
              {[["buyer", "Buy goods"], ["seller", "Sell goods"]].map(([v, t]) => <label key={v}><input type="radio" name={`${id}r`} value={v} checked={role === v} onChange={() => setRole(v)} />{t}</label>)}
            </div>
          </fieldset>
          </>}
          {problem && <p className="lg-bad" role="alert" style={{ margin: "0 0 12px" }}>{problem}</p>}
          <button className="lg-go" disabled={busy}>{busy ? "Opening the market" : online && !fresh ? "Log in to the market" : agent.trim() && !clash ? `Take ${agent.trim()} to the market` : "Log in to the market"}</button>
          <p className="lg-note">{online ? "Your password is scrambled before it is saved, and it can’t be recovered if you forget it." : "No server is connected, so there is no password. Your email and records are saved only in this browser."}</p>
        </form>
      </div>
      <div className="lg-view">
        <LiveMarket dock={false} shift={0} lift={0.02} zoom={0.8} followYou role={role} agentName={shown} />
        <div className="lg-awn"><Awning colorA="#2170D9" /></div>
      </div>
    </main>
  )
}

addPropertyControls(LoginPage, {})
