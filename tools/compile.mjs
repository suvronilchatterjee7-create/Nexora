// Compiles contracts/NexoraMarket.sol into contracts/NexoraMarket.json. Run: npm run compile
import { readFileSync, writeFileSync } from 'node:fs'
import solc from 'solc'
const dir = new URL('../contracts/', import.meta.url), source = readFileSync(new URL('NexoraMarket.sol', dir), 'utf8')
const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'NexoraMarket.sol': { content: source } }, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'cancun', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } })))
for (const e of out.errors ?? []) console.log(e.formattedMessage)
if ((out.errors ?? []).some((e) => e.severity === 'error')) process.exit(1)
const c = out.contracts['NexoraMarket.sol'].NexoraMarket
writeFileSync(new URL('NexoraMarket.json', dir), JSON.stringify({ compiler: solc.version(), abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }) + '\n')
console.log('compiled', c.evm.bytecode.object.length / 2, 'bytes')
