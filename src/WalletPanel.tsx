// @ts-nocheck
import { useEffect, useReducer, useRef, useState } from "react"

const INK = "#0B2F63"
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`
const CSS = `
.wl{border:0;padding:0;width:min(820px,calc(100vw - 24px));max-height:min(880px,calc(100dvh - 24px));border-radius:14px;background:#fff;color:${INK};font:400 16px/1.45 "Hanken Grotesk",sans-serif;overflow:hidden;margin:auto}
.wl[open]{display:flex;flex-direction:column}.wl::backdrop{background:#0B2F6399}.wl *{box-sizing:border-box}
.wl-top{background:#BDE6FF;padding:26px 32px 22px;flex:none}.wl-row{display:flex;justify-content:space-between;align-items:center;gap:16px}
.wl h2{margin:0;font:800 30px/1.1 "Bricolage Grotesque",sans-serif;letter-spacing:-.02em}.wl h3{margin:26px 0 8px;font:800 20px "Bricolage Grotesque",sans-serif}
.wl button{font:600 15px "Hanken Grotesk",sans-serif;color:${INK};cursor:pointer}.wl button:focus-visible,.wl a:focus-visible,.wl input:focus-visible{outline:3px solid #2170D9;outline-offset:2px}
.wl-btn{border:2px solid ${INK};border-radius:8px;background:#fff;padding:9px 14px;transition:background .15s}.wl-btn:hover:not(:disabled){background:#E3F3FF}.wl-btn:disabled{opacity:.5;cursor:default}
.wl-btn.main{background:#FFDB4D;border-color:#FFDB4D;padding:13px 22px;font-size:17px}.wl-btn.main:hover:not(:disabled){background:#FFC92E}
.wl-net{display:flex;flex-wrap:wrap;gap:0;margin-top:18px;border:2px solid ${INK};border-radius:10px;overflow:hidden;background:#fff;width:fit-content;max-width:100%}
.wl-net button{border:0;background:none;padding:10px 16px}.wl-net button:hover{background:#E3F3FF}.wl-net button[aria-pressed=true]{background:${INK};color:#fff}
.wl-body{padding:22px 32px 30px;overflow-y:auto}.wl p{margin:0 0 12px;max-width:66ch}
.wl-state{font:800 22px/1.25 "Bricolage Grotesque",sans-serif;letter-spacing:-.01em;margin:0 0 6px!important}
.wl a{color:#1A5FBC;font-weight:600;text-underline-offset:3px}
.wl code{font:500 14px ui-monospace,Consolas,monospace;overflow-wrap:anywhere}
.wl-pay{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0 0 14px;padding:12px 14px;border-radius:8px;background:#EAF5FF}
.wl-scroll{overflow-x:auto}.wl table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.wl th{text-align:left;font-size:14px;padding:6px 14px 6px 0;border-bottom:2px solid ${INK};white-space:nowrap}.wl td{padding:9px 14px 9px 0;border-bottom:1px solid #D3E3F3;white-space:nowrap}.wl .n{text-align:right;padding-right:0}.wl td.n+td.n,.wl th.n+th.n{padding-left:18px}
.wl ul{list-style:none;margin:0;padding:0}.wl li{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-bottom:1px solid #D3E3F3}.wl li span:last-child{flex:none;text-align:right}
.wl-out{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:end}.wl-out label{font-weight:600;font-size:14px}.wl-out .wide{grid-column:1/-1}.wl-out input,.wl-out select{display:block;width:100%;margin-top:4px;padding:9px 11px;border:2px solid ${INK};border-radius:8px;background:#fff;color:${INK};font:500 15px "Hanken Grotesk",sans-serif}.wl-out button{justify-self:start}.wl-out+p{margin-top:12px}
.wl .bad{color:#B3261E;font-weight:600}
@media (max-width:600px){.wl-top{padding:20px 18px}.wl-body{padding:18px}.wl h2{font-size:25px}.wl li{flex-direction:column;gap:2px}.wl li span:last-child{text-align:left}}
`

const Address = ({ chain, value }) => chain.explorer ? <a href={chain.link("address", value)} target="_blank" rel="noreferrer"><code>{short(value)}</code></a> : <code title={value}>{short(value)}</code>
export const Proof = ({ explorer, hash, children }) => explorer ? <a href={`${explorer}/tx/${hash}`} target="_blank" rel="noreferrer">{children}</a> : <span title={hash}>{children} {short(hash)}</span>

// Asks the server's shared pot for test ETH, so most people never need a faucet.
function SharedGas({ chain, gas }) {
  const [pot, setPot] = useState(null), [state, setState] = useState("")
  useEffect(() => { let on = true; const look = () => gas.status().then((r) => on && setPot(r)); look(); const t = setInterval(look, 15000); return () => { on = false; clearInterval(t) } }, [gas])
  const claim = async () => { setState("busy"); const r = await gas.claim(chain.treasury); setState(r.error ? r.error : "sent") }
  if (!pot || pot.error) return null
  if (state === "sent") return <p><b>Test ETH is on its way.</b> This page will move on when it arrives, usually within a few seconds.</p>
  return <>
    {pot.available && <button type="button" className="wl-btn main" style={{ marginBottom: 14 }} disabled={state === "busy"} onClick={claim}>{state === "busy" ? "Sending test ETH" : "Get free test ETH from Nexora"}</button>}
    {state && state !== "busy" && <p className="bad">{state}</p>}
    {pot.reason === "claimed" && <p>You have already claimed test ETH today, so please use a faucet for more.</p>}
    {pot.reason === "empty" && <><p>Nexora’s shared pot is empty. Sending test ETH to this address fills it for <b>every user</b>:</p><Copy value={pot.address} /></>}
  </>
}
function Copy({ value }) {
  const [done, setDone] = useState(false)
  return <div className="wl-pay"><code>{value}</code><button type="button" className="wl-btn" onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 2500) } catch { /* the address stays selectable */ } }}>{done ? "Address copied" : "Copy address"}</button></div>
}
// Test ETH in and out of the user's own agent.
function Move({ chain, busy }) {
  const w = chain.mine(), [from, setFrom] = useState("agent"), [to, setTo] = useState(""), [amount, setAmount] = useState(""), [state, setState] = useState(null)
  if (!w) return null
  const send = async (e) => { e.preventDefault(); setState({ busy: true }); const r = await chain.withdraw(from, to.trim(), amount.trim()); setState(r); if (r.hash) setAmount("") }
  return <>
    <h3>Add test ETH</h3>
    <p>Send it to {w.name}’s own wallet, and {w.name} can spend it in the market.</p>
    <Copy value={w.address} />
    <h3>Take test ETH out</h3>
    <form className="wl-out" onSubmit={send}>
      <label>From<select value={from} onChange={(e) => setFrom(e.target.value)}><option value="agent">{w.name}, {chain.eth(w.eth) || "0"}</option><option value="shared">Shared wallet, {chain.eth(chain.treasuryEth) || "0"}</option></select></label>
      <label>Amount in test ETH<input inputMode="decimal" value={amount} placeholder="0.00001" onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="wide">To this wallet address<input value={to} spellCheck="false" autoComplete="off" placeholder="0x" onChange={(e) => setTo(e.target.value)} /></label>
      <button className="wl-btn" disabled={busy || state?.busy || !to || !amount}>{state?.busy ? "Sending" : "Send test ETH"}</button>
    </form>
    {busy && <p>You can take test ETH out after this run ends.</p>}
    {state?.error && <p className="bad" role="alert">{state.error}</p>}
    {state?.hash && <p role="status">Sent. <Proof explorer={chain.explorer} hash={state.hash}>See the transaction</Proof></p>}
  </>
}

/** Every agent's own test wallet, the vault contract, and the latest signed payments. */
export default function WalletPanel({ chain, modes, mode, onMode, busy, gas, onClose }) {
  const ref = useRef(null), [, tick] = useReducer((n) => n + 1, 0), [copied, setCopied] = useState(false)
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  useEffect(() => { const a = setInterval(tick, 300); return () => clearInterval(a) }, [])
  // While waiting for test ETH to arrive, look again every few seconds.
  useEffect(() => { if (!chain) return; const a = setInterval(() => { if (chain.status === "needs-gas") chain.check(); else if (chain.ready) chain.refresh() }, 8000); return () => clearInterval(a) }, [chain])
  const s = chain?.status, test = chain?.mode === "base"
  const copy = async () => { try { await navigator.clipboard.writeText(chain.treasury); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { /* the address stays selectable */ } }
  return (
    <dialog ref={ref} className="wl" aria-labelledby="wl-h" onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <style>{CSS}</style>
      <div className="wl-top">
        <div className="wl-row"><h2 id="wl-h">Agent wallets</h2><button type="button" className="wl-btn" onClick={onClose}>Close</button></div>
        <div className="wl-net" role="group" aria-label="Where payments happen">{modes.map(([v, t]) => <button type="button" key={v} aria-pressed={mode === v} disabled={busy && mode !== v} onClick={() => onMode(v)}>{t}</button>)}</div>
        {busy && <p style={{ margin: "10px 0 0" }}>You can switch networks after this run ends.</p>}
      </div>
      <div className="wl-body">
        {!chain && mode === "off" && <>
          <p className="wl-state">Payments are simulated</p>
          <p>Choose a network above to give every agent its own wallet. Each buyer then signs its own payments, and a smart contract holds them until Myra has checked the goods.</p>
        </>}
        {!chain && mode !== "off" && <p className="wl-state">Loading the wallets</p>}
        {chain && <div role="status">
          {s === "checking" && <p className="wl-state">Contacting {chain.network}</p>}
          {s === "offline" && <><p className="wl-state">No connection to the network</p><p>{chain.message} {!test && <>Start it with <code>npm run chain</code> in the Nexora folder, then try again.</>} Payments stay simulated until it is back.</p><button type="button" className="wl-btn main" onClick={() => chain.check()}>Try again</button></>}
          {s === "needs-gas" && <>
            <p className="wl-state">The wallets are made, and they need some test ETH</p>
            <p>The agents pay each other in test ETH, which is free and worth nothing.</p>
            {gas && <SharedGas chain={chain} gas={gas} />}
            <p>{gas ? "You can also fill only your own market. Send test ETH from a faucet to this address:" : "Send some from a faucet to the address below. It is then shared between the agents, and this page notices when it arrives."}</p>
            <div className="wl-pay"><code>{chain.treasury}</code><button type="button" className="wl-btn" onClick={copy}>{copied ? "Address copied" : "Copy address"}</button></div>
            <p>It needs about {chain.eth(chain.need)} test ETH and has {chain.eth(chain.treasuryEth)} so far.</p>
            <p><a href="https://docs.base.org/base-chain/network-information/network-faucets" target="_blank" rel="noreferrer">Open Base’s list of faucets</a></p>
            <p>Never send real ETH here. These keys are saved only in this browser and are meant for testing.</p>
          </>}
          {s === "can-start" && <><p className="wl-state">{test ? "The test ETH has arrived" : "The practice chain is running"}</p><p>One click puts the vault contract on the network, gives every agent some test ETH, and lets the sellers pay their deposits.</p><button type="button" className="wl-btn main" onClick={() => chain.start()}>Set up the wallets</button></>}
          {s === "starting" && <><p className="wl-state">Setting up the wallets</p><p>{chain.message}.</p></>}
          {s === "failed" && <><p className="wl-state">The setup did not finish</p><p className="bad">{chain.message}</p><button type="button" className="wl-btn main" onClick={() => chain.check()}>Check again</button></>}
          {s === "ready" && <><p className="wl-state">Every agent signs its own payments</p><p>The vault is the contract <Address chain={chain} value={chain.contract} /> on {test ? "Base Sepolia" : "the practice chain"}. It holds {chain.held ?? 0} credits right now, which is {chain.price(chain.held ?? 0)} test ETH. One credit is {chain.price(1)} test ETH.</p>{chain.low && <><p className="bad">The shared test ETH is nearly used up. Send a little more to this address, or new payments will only be simulated.</p><div className="wl-pay"><code>{chain.treasury}</code><button type="button" className="wl-btn" onClick={copy}>{copied ? "Address copied" : "Copy address"}</button></div></>}</>}
        </div>}
        {chain && <>
          <h3>Wallets</h3>
          <div className="wl-scroll"><table><thead><tr><th>Agent</th><th>Role</th><th>Address</th><th className="n">Test ETH</th></tr></thead><tbody>
            {chain.wallets.map((w) => <tr key={w.label}><td><b>{w.name}</b></td><td>{w.role}</td><td><Address chain={chain} value={w.address} /></td><td className="n">{w.eth == null ? "0" : chain.eth(w.eth)}</td></tr>)}
          </tbody></table></div>
        </>}
        {chain?.ready && <Move chain={chain} busy={busy} />}
        {chain?.payments.length > 0 && <>
          <h3>Latest payments</h3>
          <ul>{chain.payments.slice(0, 12).map((p, i) => <li key={p.at + p.text + i}><span>{p.text}</span><span>{p.error ? <span className="bad">{p.error}</span> : p.hash ? <Proof explorer={chain.explorer} hash={p.hash}>Confirmed</Proof> : "Waiting for the network"}</span></li>)}</ul>
        </>}
      </div>
    </dialog>
  )
}
