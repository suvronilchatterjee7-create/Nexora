// Connects the agents to the AI model on this laptop. The public website can't reach it, so it keeps the written rules.
import { useEffect, useReducer, useState } from 'react'
import { createBrain } from './brain.js'

const KEY = 'nexora-haggling', here = ['localhost', '127.0.0.1'].includes(location.hostname)

export function useBrain(active) {
  const [mode, setMode] = useState(() => (localStorage.getItem(KEY) === 'rules' ? 'rules' : 'ai')), [brain, setBrain] = useState(null), [, redraw] = useReducer((n) => n + 1, 0)
  const on = here && active && mode === 'ai'
  useEffect(() => { if (on && !brain) setBrain(createBrain(redraw)) }, [on, brain])
  if (!here) return null
  return { mode, brain: on ? brain : null, onMode: (m) => { localStorage.setItem(KEY, m); setMode(m) } }
}
