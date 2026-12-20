// Remembers which network this browser uses, and loads the blockchain code only when it is needed.
import { useEffect, useRef, useState } from 'react'

const KEY = 'nexora-network', here = ['localhost', '127.0.0.1'].includes(location.hostname)
// The practice chain runs on the same laptop, so the public website does not offer it.
const MODES = [['off', 'Simulated'], ['base', 'Base Sepolia testnet'], ...(here ? [['local', 'Practice chain']] : [])]

export function useWallets(user) {
  const [mode, setMode] = useState(() => { const m = localStorage.getItem(KEY); return MODES.some(([v]) => v === m) ? m : 'off' }), [chain, setChain] = useState(null), last = useRef(null)
  useEffect(() => {
    let gone = false
    setChain(null)
    if (user && mode !== 'off') import('./chain.js').then(({ createChain }) => { if (!gone) setChain(last.current = createChain(mode, user)) }).catch((e) => console.error(e))
    return () => { gone = true; last.current?.close(); last.current = null }
  }, [mode, user])
  return { chain, mode, modes: MODES, onMode: (m) => { localStorage.setItem(KEY, m); setMode(m) } }
}
