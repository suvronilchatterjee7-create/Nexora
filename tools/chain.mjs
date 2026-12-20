// Runs a practice blockchain on this laptop, for testing or when the venue Wi-Fi fails. Run: npm run chain
import { spawn } from 'node:child_process'
import anvil from './anvil-path.mjs'
console.log('The practice chain is starting on http://127.0.0.1:8545. Keep this window open, and press Ctrl+C to stop it.')
const node = spawn(anvil, ['--host', '127.0.0.1', '--port', '8545', '--silent'], { stdio: 'inherit' })
node.on('error', () => { console.error('Anvil is not installed. Run npm install first.'); process.exit(1) })
node.on('exit', (code) => process.exit(code ?? 0))
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => node.kill())
