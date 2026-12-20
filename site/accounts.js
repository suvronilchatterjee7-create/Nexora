// Accounts and their finished deals, kept in this browser under the user's email.
// Used on its own only when no server is available. With a server, this just remembers who has logged in here.
import { nameProblem } from '../src/NexoraEngine.tsx'

const ACCOUNTS = 'nexora-accounts', BANK = 'nexora-bank', SESSION = 'nexora-profile', CAP = 2000
export const cleanEmail = (e) => String(e || '').trim().toLowerCase()
export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail(e))
const read = (key) => { try { const b = JSON.parse(localStorage.getItem(key)); return b && typeof b === 'object' && !Array.isArray(b) ? b : {} } catch { return {} } }
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true } catch (e) { console.error('This browser could not save the data.', e); return false } }

// Most recent first, for the login page.
export const accounts = () => Object.entries(read(ACCOUNTS)).map(([email, a]) => ({ ...a, email })).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0))

export function session() {
  const p = read(SESSION)
  return validEmail(p.email) && p.name && p.agentName && !nameProblem(p.agentName) && ['buyer', 'seller'].includes(p.role) ? p : null
}
// Someone who logged in before emails were added keeps what they had typed.
export const oldSession = () => { const p = read(SESSION); return p.name && !p.email ? p : null }

export function logIn(p) {
  const who = { email: cleanEmail(p.email), name: p.name, agentName: p.agentName, role: p.role }
  const all = read(ACCOUNTS), bank = read(BANK), oldKey = who.name.trim().toLowerCase()
  // Records used to be filed under the name, so move them to the first account with that name.
  if (!Object.hasOwn(all, who.email) && !oldKey.includes('@') && Array.isArray(bank[oldKey])) {
    bank[who.email] = [...bank[oldKey], ...(Array.isArray(bank[who.email]) ? bank[who.email] : [])]
    delete bank[oldKey]
    write(BANK, bank)
  }
  write(ACCOUNTS, { ...all, [who.email]: { name: who.name, agentName: who.agentName, role: who.role, lastSeen: Date.now() } })
  write(SESSION, who)
  return who
}
// Only the session ends here. The account and its records stay.
export const logOut = () => localStorage.removeItem(SESSION)

// With a server: remember the email and agent for next time, never the password.
export const remember = (p) => write(ACCOUNTS, { ...read(ACCOUNTS), [cleanEmail(p.email)]: { name: p.name, agentName: p.agentName, role: p.role, lastSeen: Date.now(), server: true } })
export const forget = (email) => { const all = read(ACCOUNTS); delete all[cleanEmail(email)]; write(ACCOUNTS, all) }
export const forgetLocalDeals = (email) => { const b = read(BANK); delete b[cleanEmail(email)]; write(BANK, b) }

export const entriesFor = (email) => { const b = read(BANK), k = cleanEmail(email); return Object.hasOwn(b, k) && Array.isArray(b[k]) ? b[k] : [] }
export function addEntry(email, entry) {
  const next = [...entriesFor(email), entry].slice(-CAP)
  write(BANK, { ...read(BANK), [cleanEmail(email)]: next })
  return next
}
