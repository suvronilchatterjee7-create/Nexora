// Finds the Anvil program that npm installed for this computer.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const exe = process.platform === 'win32' ? 'anvil.exe' : 'anvil', cpu = process.arch === 'x64' ? 'amd64' : process.arch
const path = fileURLToPath(new URL(`../node_modules/@foundry-rs/anvil-${process.platform}-${cpu}/bin/${exe}`, import.meta.url))
export default existsSync(path) ? path : 'anvil'
