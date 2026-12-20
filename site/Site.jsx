// The local Nexora site: landing page, then login, then the 3D market.
import { useCallback, useEffect, useState } from 'react'
import './site.css'
import LiveMarket from '../src/LiveMarket.tsx'
import HaggleGame from '../src/HaggleGame.tsx'
import FakeFinder from '../src/FakeFinder.tsx'
import MoneyPath from '../src/MoneyPath.tsx'
import Awning from '../src/Awning.tsx'
import LoginPage from '../src/LoginPage.tsx'
import NexoraApp from '../src/NexoraApp.tsx'
import { accounts, addEntry, entriesFor, forget, logIn, logOut, oldSession, remember, session } from './accounts.js'
import * as server from './server.js'
import { useBrain } from './useBrain.js'
import { useWallets } from './useWallets.js'
import { exportReport } from './report.js'

export default function Site() {
  const [path, setPath] = useState(location.pathname), [profile, setProfile] = useState(null), [entries, setEntries] = useState([]), [place, setPlace] = useState('loading') // then 'server' or 'browser'
  const go = useCallback((to, replace) => { history[replace ? 'replaceState' : 'pushState'](null, '', to); setPath(location.pathname); scrollTo(0, 0) }, [])
  const online = place === 'server'
  const enter = async (user) => { remember(user); setProfile(user); setEntries(await server.loadDeals(user.email)) }
  // Without a server, everything stays in this browser.
  const saveHere = (p) => { const who = p ? logIn(p) : logOut(); setProfile(who || null); setEntries(entriesFor(who?.email)) }

  useEffect(() => {
    server.me().then(async (r) => {
      if (r.database === false) { saveHere(session()); if (!session()) setProfile(null); setPlace('browser'); return }
      if (r.user) await enter(r.user)
      setPlace('server')
    })
  }, [])

  const login = async (p) => {
    if (!online) { saveHere(p); go('/market'); return {} }
    const r = p.fresh ? await server.signUp(p) : await server.logInOnline(p)
    if (r.error) return r
    await enter(r.user); go('/market')
    return {}
  }
  const change = (c) => { if (online) { setProfile((p) => ({ ...p, ...c })); remember({ ...profile, ...c }); server.changeProfile(c) } else saveHere({ ...profile, ...c }) }
  const leave = async () => { if (online) { await server.logOutOnline(); setProfile(null); setEntries([]) } else saveHere(null); go('/login') }
  const bank = (e) => { if (online) { setEntries((l) => [...l, e]); server.sendDeal(profile.email, e) } else setEntries(addEntry(profile.email, e)) }
  const erase = async (password) => { const r = await server.deleteAccount(password); if (r.error) return r.error; forget(profile.email); setProfile(null); setEntries([]); go('/'); return null }

  useEffect(() => {
    const back = () => setPath(location.pathname)
    const click = (e) => {
      const a = e.target.closest?.('a[href^="/"]')
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault(); go(a.getAttribute('href'))
    }
    addEventListener('popstate', back); document.addEventListener('click', click)
    return () => { removeEventListener('popstate', back); document.removeEventListener('click', click) }
  }, [go])

  // The market needs an agent, so anyone without one is sent to log in first.
  const page = path === '/market' ? (profile ? 'market' : 'login') : path === '/login' ? 'login' : 'home'
  useEffect(() => {
    if (path === '/market' && !profile && place !== 'loading') go('/login', true)
    document.title = { home: 'Nexora', login: 'Log in to Nexora', market: 'Nexora market' }[page]
  }, [path, page, profile, place, go])

  const thinking = useBrain(page !== 'home') // starts on the login page, because the model takes a while to load
  const wallets = useWallets(page === 'market' ? profile?.email : null)

  if (place === 'loading' && page !== 'home') return <main className="waiting"><p role="status">Opening Nexora</p></main>
  if (page === 'login') return <LoginPage server={online} profile={profile || oldSession()} accounts={accounts()} dealsFor={(email) => entriesFor(email).length} onLogin={login} />
  if (page === 'market') return <div style={{ height: '100dvh' }}><NexoraApp key={profile.email} startAs={profile.role} agentName={profile.agentName} home="/" wallets={{ ...wallets, gas: online ? server.gas : null }} thinking={thinking} user={profile.name} entries={entries} onDeal={bank} onExport={(day) => exportReport(profile.name, entries, day)} onErase={online ? erase : null} onChange={change} onLogout={leave} /></div>
  return <Landing profile={profile} />
}

function Landing({ profile }) {
  const to = profile ? '/market' : '/login', label = profile ? `Go to the market with ${profile.agentName}` : 'Log in to the market'
  return (
    <div className="site">
      <header className="hero">
        <div className="hero-market"><LiveMarket shift={0.2} lift={0.055} zoom={0.88} caption /></div>
        <div className="awn"><Awning /></div>
        <nav>
          <a className="logo" href="/">Nexora</a>
          <div className="links"><a className="jump" href="#haggle">Beat Aarav</a><a className="jump" href="#fakes">Find the fake</a><a className="jump" href="#money">Follow the money</a><a href={to}>{profile ? 'Market' : 'Log in'}</a></div>
        </nav>
        <div className="hero-copy">
          <h1>Send an agent to market and watch it haggle</h1>
          <p>Nexora is a simulated market where bots buy, sell and bargain. This demo runs by itself, so watch Arya shop before you send your own.</p>
          <a className="btn" href={to}>{label}</a>
        </div>
      </header>
      <section id="haggle" className="yellow"><div className="wrap haggle">
        <div><h2>Beat Aarav before his tea runs out</h2><p>Aarav sells weather data and hides the lowest price he would take. Every offer costs him a cup of tea, and an insult costs him two.</p></div>
        <HaggleGame />
      </div></section>
      <section id="fakes" className="white"><div className="wrap">
        <div className="fakes"><h2 className="big">One of these files is a fake</h2><p>Both promise 500 rows of weather. Skimming the start tells you nothing, which is why our inspector counts every row before anyone gets paid.</p></div>
        <FakeFinder />
      </div></section>
      <section id="money" className="sky"><div className="wrap"><h2 className="money">Drag the coin and see who ends up with it</h2><MoneyPath /></div></section>
      <section className="blue"><div className="wrap closing">
        <div><h2>Write the orders, then let your agent do the shopping</h2><p>Buyers watch every deal in the 3D square. Sellers get a plain dashboard that draws each buyer’s bargaining.</p><a className="btn yellow-btn" href={to}>{label}</a></div>
        <div className="slip"><b>{profile?.agentName || 'Arya'}</b><dl>{[['Total to spend', '100'], ['Most to pay per deal', '30'], ['Shopping for', 'Any goods'], ['Haggling style', 'Balanced']].map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></div>
      </div></section>
      <footer><div className="foot-awn"><Awning colorA="#2170D9" colorB="#FFFFFF" /></div>
        <div className="foot"><div><span className="logo">Nexora</span><p>This is a practice prototype. The bots follow written rules, and the credits are pretend.</p></div><p>Built by Team Havoc, Suvronil Chatterjee and Roshni Ghosh</p></div>
      </footer>
    </div>
  )
}
